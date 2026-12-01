"use client";
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";
import {useAuth} from "@/auth/AuthProvider";
import {useNFV} from "@/state/NFVContext";
import type {CSAOverview,Locale} from "@/types";
import {getCsaOverview,getOwnedCsaPurchaseStatus,type CsaPurchaseStatus} from "@/account/csa-service";
import {CSA_PENDING_STORAGE_KEY,canonicalCsaRequestCode,csaPendingStorageKey,readCsaPendingEvidence,readCsaPendingSnapshot,resolveCsaPendingMemberReference,conservativeCsaAttempt,type CsaAttemptReference,discardCsaPending,clearGuestCsaPending,saveCsaPending,cancelCsaPrepared,withCsaAttemptLock} from "./csa-pending-storage";

export type CsaSubmittedAttempt={requestCode:string;phase:"storage_blocked"|"preparing"|"prepared"|"exposed"|"in_flight"|"unresolved"|"rejected";rejectionCode?:string;operationId?:string};
type RecoveryStorage=Parameters<typeof readCsaPendingSnapshot>[0];
type RecoverySource=RecoveryStorage|Pick<Window,"localStorage">|null;
type StorageProblem=ReturnType<typeof readCsaPendingEvidence>["problem"]|"unavailable";
export type CsaRecovery={snapshot:string|null;storageAvailable:boolean;storageProblem:StorageProblem;error:boolean;cleanupError:boolean;official:CsaPurchaseStatus|null;open:CsaPurchaseStatus|null;memoryValue:CsaPurchaseStatus|null;durableValue:CsaPurchaseStatus|null;historical:CsaPurchaseStatus|null;verified:CsaPurchaseStatus|null;value:CsaPurchaseStatus|null;durable:CsaAttemptReference|null;attempts:CsaAttemptReference[];preparations:CsaAttemptReference[];rejections:CsaAttemptReference[];unresolvedCodes:string[];outcomes:Map<string,CsaPurchaseStatus|null>;inFlight:boolean};
function memoryEvidence(value:CsaSubmittedAttempt|null,requestCode:string|null):CsaAttemptReference|null{
 if(!value||!requestCode||value.phase==="preparing"||value.phase==="storage_blocked")return null;
 const {phase,rejectionCode,operationId}=value;
 return {requestCode,phase:phase==="in_flight"||phase==="unresolved"?"submitted":phase,...(rejectionCode?{rejectionCode}:{}),...(operationId?{operationId}:{})};
}
export function isCsaOpen(value:CsaPurchaseStatus|null|undefined):boolean{return !!value&&["pending","payment_confirmed"].includes(value.status);}
const alwaysActive=()=>true;
/** One narrow read, each exact code once. Roles are independent even when one code has several roles. */
export async function readCsaRecovery(source:RecoverySource,subject:string,locale:Locale,memory:CsaSubmittedAttempt|null=null,cached:CSAOverview|null=null,extraCode?:string,active:()=>boolean=alwaysActive):Promise<CsaRecovery>{
 let evidence:ReturnType<typeof readCsaPendingEvidence>|null=null,storageProblem:StorageProblem=null,officialCode:string|null=null;
 const memoryCode=canonicalCsaRequestCode(memory?.requestCode),requestedCode=canonicalCsaRequestCode(extraCode);
 let error=!!memory&&!memoryCode||extraCode!==undefined&&!requestedCode;
 if(active())try{
  const storage=source&&"localStorage" in source?source.localStorage:source;
  if(storage)evidence=readCsaPendingEvidence(storage,subject);
  storageProblem=evidence?evidence.problem:"unavailable";
 }catch{storageProblem="unavailable";}

 const durable=evidence?.attempt??null,hint=evidence?.reference??null;
 const unknownAttempt=evidence?.problem&&!durable?evidence.attemptCode:null;
 const durableCode=durable?.phase==="cancelled"?null:durable?.requestCode??unknownAttempt;
 const outcomes=new Map<string,CsaPurchaseStatus|null>(),attempts:CsaAttemptReference[]=[];
 const local=memoryEvidence(memory,memoryCode);
 if(local)attempts.push(durable?.requestCode===local.requestCode?conservativeCsaAttempt(local,durable):local);
 if(durable&&durable.requestCode!==local?.requestCode)attempts.push(durable);

 if(active())try{
  const overview=cached&&!evidence?.problem&&!attempts.some(item=>item.phase!=="cancelled")&&!extraCode?cached:await getCsaOverview(locale,{fresh:true});
  const open=overview.upcoming.filter(item=>item.kind==="purchase_request");
  if(open.length>1)throw Error("ambiguous_pending_purchase");
  officialCode=open[0]?.kind==="purchase_request"?canonicalCsaRequestCode(open[0].requestCode):null;
  if(open.length&&!officialCode)throw Error("invalid_pending_purchase");
 }catch{error=true;}
 const codes=new Set([officialCode,...attempts.filter(item=>item.phase!=="cancelled").map(item=>item.requestCode),unknownAttempt,hint?.requestCode,requestedCode]);
 for(const code of codes){
  if(!code)continue;
  if(!active())break;
  try{outcomes.set(code,await getOwnedCsaPurchaseStatus(code));}catch{error=true;}
 }
 if(!active()){outcomes.clear();officialCode=null;error=true;}
 if(officialCode&&!outcomes.get(officialCode))error=true;

 const official=officialCode?outcomes.get(officialCode)??null:null;
 const memoryValue=memoryCode?outcomes.get(memoryCode)??null:null,durableValue=durableCode?outcomes.get(durableCode)??null:null,historical=hint?outcomes.get(hint.requestCode)??null:null;
 const open=[official,durableValue,memoryValue,historical,...outcomes.values()].find(isCsaOpen)??null;
 const unresolvedCodes=attempts.filter(item=>item.phase==="submitted"&&!outcomes.get(item.requestCode)).map(item=>item.requestCode);
 if(unknownAttempt&&!outcomes.get(unknownAttempt)&&!unresolvedCodes.includes(unknownAttempt))unresolvedCodes.push(unknownAttempt);
 const preparations=attempts.filter(item=>(item.phase==="prepared"||item.phase==="exposed")&&!outcomes.get(item.requestCode));
 const rejections=attempts.filter(item=>item.phase==="rejected"&&!outcomes.get(item.requestCode));
 const verified=durableValue??memoryValue;
 const value=open??verified??official??historical;
 return {snapshot:evidence?.snapshot??null,storageAvailable:!!evidence,storageProblem,error:error||!evidence||!!storageProblem,cleanupError:false,official,open,memoryValue,durableValue,historical,verified,value,durable,attempts,preparations,rejections,unresolvedCodes,outcomes,inFlight:memory?.phase==="in_flight"};
}
/** Resolving B persists B, never the first successful (possibly older A) lookup. */
async function persistRecovery(storage:RecoveryStorage,subject:string,result:CsaRecovery,active:()=>boolean):Promise<void>{
 if(!active()||!result.storageAvailable||result.error)return;
 const hint=resolveCsaPendingMemberReference(result.snapshot,{subject});
 if(readCsaPendingSnapshot(storage,subject)!==result.snapshot){result.error=true;return;}
 if(!result.value&&!hint)return; // Unknown submissions/preparations are retained without a write.
 await withCsaAttemptLock(window,subject,async()=>{
  if(!active())return;
  if(readCsaPendingSnapshot(storage,subject)!==result.snapshot){result.error=true;return;}
  const unexposed=result.durable;
  if(result.open&&unexposed?.phase==="prepared"&&!unexposed.legacy&&result.attempts.find(item=>item.requestCode===unexposed.requestCode)?.phase==="prepared"&&result.outcomes.get(unexposed.requestCode)===null){
   if(!cancelCsaPrepared(storage,subject,unexposed.requestCode,result.snapshot,false))throw Error("payment_reference_conflict");
   result.snapshot=readCsaPendingSnapshot(storage,subject);
   result.durable={requestCode:unexposed.requestCode,phase:"cancelled"};
   result.attempts=result.attempts.map(item=>item.requestCode===unexposed.requestCode?result.durable!:item);
   result.preparations=result.preparations.filter(item=>item.requestCode!==unexposed.requestCode);
  }
  const exact=result.durableValue;
  const resolving=!!exact&&!(result.inFlight&&result.memoryValue?.requestCode===result.durable?.requestCode);
  const value=exact??result.open??result.value;
  const retain=result.attempts.find(item=>item.requestCode!==result.durable?.requestCode&&item.phase==="submitted"&&!result.outcomes.get(item.requestCode));
  if(value){
   if(!saveCsaPending(storage,subject,value,result.snapshot,resolving?result.durable?.requestCode:undefined,resolving?retain:undefined))result.cleanupError=true;
  }else if(!result.attempts.some(item=>item.phase!=="cancelled")&&hint){
   if(!discardCsaPending(storage,{subject},hint.requestCode,result.snapshot))result.cleanupError=true;
  }
  result.snapshot=readCsaPendingSnapshot(storage,subject);
 });
}
/** Overview discovers open requests; it cannot fence a previously dispatched confirmation. */
export function useCsaPendingPurchase(subject:string,submitted:CsaSubmittedAttempt|null=null,isPageActive:()=>boolean=alwaysActive){
 const auth=useAuth(),{ui,data,accountSessionKey}=useNFV();
 const session=auth.status==="authenticated"&&auth.session?.subject===subject&&accountSessionKey===subject?auth.session:null;
 const requestCode=submitted?.requestCode??null,phase=submitted?.phase??null,rejectionCode=submitted?.rejectionCode,operationId=submitted?.operationId;
 const [attempt,setAttempt]=useState(0);
 const cached=ui.accountFetchState.csa==="ready"?data.csa:null;
 const [result,setResult]=useState<(CsaRecovery&{session:typeof session;attempt:number;cached:typeof cached;locale:typeof ui.locale;state:typeof ui.accountFetchState.csa;requestCode:typeof requestCode;phase:typeof phase;rejectionCode:typeof rejectionCode;operationId:typeof operationId;readEpoch:number})|null>(null);
 const epoch=useRef(0),documentActive=useRef(true),pageActive=useRef(isPageActive);
 const primed=useRef<{session:typeof session;locale:Locale;code:string;value:CsaRecovery}|null>(null);
 const previousExact=useRef<{session:typeof session;memoryCode:string;durableCode:string;snapshot:string|null}|null>(null);
 const retry=useCallback(()=>{
  epoch.current+=1;primed.current=null;
  setAttempt(value=>value+1);
 },[]);
 useLayoutEffect(()=>{pageActive.current=isPageActive;},[isPageActive]);
 useLayoutEffect(()=>{
  epoch.current+=1;
  return()=>{epoch.current+=1;};
 },[session,subject,ui.locale,ui.accountFetchState.csa,cached,attempt,requestCode,phase,rejectionCode,operationId]);
 useEffect(()=>{clearGuestCsaPending(window);},[subject]);
 useEffect(()=>{
  if(!session||phase==="preparing")return;
  const readEpoch=epoch.current;
  const active=()=>documentActive.current&&readEpoch===epoch.current&&pageActive.current();
  const read=async()=>{
   if(!active())return;
   // Accessing the property itself may throw before any storage method is called.
   let storage:RecoveryStorage|null=null;
   try{storage=window.localStorage;}catch{/* Reconcile exact API evidence with storage unavailable. */}
   let seed:CsaRecovery|null=null;
   if(storage&&phase==="exposed"&&primed.current?.session===session&&primed.current.locale===ui.locale&&primed.current.code===requestCode){
    try{if(readCsaPendingSnapshot(storage,subject)===primed.current.value.snapshot)seed=primed.current.value;}catch{/* A failed current read must reconcile as unavailable. */}
    primed.current=null;
   }
   const memory:CsaSubmittedAttempt|null=requestCode&&phase?{requestCode,phase,rejectionCode,operationId}:null;
   const outcome=seed??await readCsaRecovery(storage,subject,ui.locale,memory,attempt===0?cached:null,undefined,active);
   if(!active())return;
   const prior=previousExact.current;
   const samePrior=!!prior&&prior.session===session&&prior.memoryCode===requestCode&&prior.snapshot===outcome.snapshot&&prior.durableCode===outcome.historical?.requestCode;
   // The newer durable result keeps its precedence after it has become the stored hint.
   if(samePrior&&!outcome.open&&!outcome.durableValue)outcome.value=outcome.historical;
   try{if(storage)await persistRecovery(storage,subject,outcome,active);}catch{outcome.cleanupError=true;}
   if(!active())return;
   if(!outcome.error&&!outcome.cleanupError){
    const exact=outcome.durableValue;
    if(requestCode&&exact&&exact.requestCode!==requestCode&&resolveCsaPendingMemberReference(outcome.snapshot,{subject})?.requestCode===exact.requestCode){
     previousExact.current={session,memoryCode:requestCode,durableCode:exact.requestCode,snapshot:outcome.snapshot};
    }else if(!samePrior||prior?.snapshot!==outcome.snapshot)previousExact.current=null;
   }
   setResult({...outcome,session,attempt,cached,locale:ui.locale,state:ui.accountFetchState.csa,requestCode,phase,rejectionCode,operationId,readEpoch});
  };
  if(attempt===0&&ui.accountFetchState.csa==="loading"&&!requestCode)return;
  void read();
 },[session,subject,ui.locale,ui.accountFetchState.csa,cached,attempt,requestCode,phase,rejectionCode,operationId]);
 useEffect(()=>{
  if(!subject)return;
  const changed=(event:StorageEvent)=>{if(event.key===null||event.key===CSA_PENDING_STORAGE_KEY||event.key===csaPendingStorageKey(subject))retry();};
  const hidden=()=>{documentActive.current=false;epoch.current+=1;primed.current=null;};
  const restored=(event:PageTransitionEvent)=>{if(event.persisted){documentActive.current=true;retry();}};
  window.addEventListener("storage",changed);window.addEventListener("pageshow",restored);
  window.addEventListener("pagehide",hidden);
  return()=>{window.removeEventListener("storage",changed);window.removeEventListener("pageshow",restored);window.removeEventListener("pagehide",hidden);};
 },[subject,retry]);
 const primePrepared=(value:CsaRecovery,code:string,snapshot:string)=>{
  const exposed:CsaAttemptReference={requestCode:code,phase:"exposed"};
  primed.current={session,locale:ui.locale,code,value:{...value,snapshot,durable:exposed,attempts:[exposed],preparations:[exposed],rejections:[],unresolvedCodes:[],inFlight:false}};
 };
 const resolved=!!session&&result?.session===session&&result.attempt===attempt&&result.cached===cached&&result.locale===ui.locale&&result.state===ui.accountFetchState.csa&&result.requestCode===requestCode&&result.phase===phase&&result.rejectionCode===rejectionCode&&result.operationId===operationId&&ui.accountFetchState.csa!=="loading";
 const isCurrent=()=>resolved&&documentActive.current&&result.readEpoch===epoch.current&&pageActive.current();
 const reconciled=resolved&&!result.error,unresolved=resolved&&result.unresolvedCodes.length>0;
 return {primePrepared,isCurrent,outcomes:resolved?result.outcomes:new Map<string,CsaPurchaseStatus|null>(),snapshot:resolved?result.snapshot:null,storageAvailable:resolved?result.storageAvailable:undefined,storageProblem:resolved?result.storageProblem:null,ready:!subject||reconciled&&!result.cleanupError&&!unresolved&&!result.rejections.length&&!result.preparations.length&&!result.inFlight,reconciled,unresolved,error:resolved&&result.error,cleanupError:resolved&&result.cleanupError,value:resolved?result.value:null,official:resolved?result.official:null,open:resolved?result.open:null,memoryValue:resolved?result.memoryValue:null,durableValue:resolved?result.durableValue:null,verified:resolved?result.verified:null,historical:resolved?result.historical:null,rejected:resolved?result.rejections[0]??null:null,attempts:resolved?result.attempts:[],preparations:resolved?result.preparations:[],rejections:resolved?result.rejections:[],submittedRequestCodes:resolved?result.unresolvedCodes:[],readId:resolved?result:null,retry};
}
