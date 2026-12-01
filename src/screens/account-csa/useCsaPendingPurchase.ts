"use client";
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";
import {useAuth} from "@/auth/AuthProvider";
import {useNFV} from "@/state/NFVContext";
import type {CSAOverview,Locale} from "@/types";
import {getCsaOverview,getOwnedCsaPurchaseStatus,type CsaPurchaseStatus} from "@/account/csa-service";
import {CSA_PENDING_STORAGE_KEY,csaPendingStorageKey,readCsaPendingSnapshot,resolveCsaPendingMemberReference,resolveCsaPaymentAttempt,conservativeCsaAttempt,type CsaAttemptReference,discardCsaPending,clearGuestCsaPending,saveCsaPending,cancelCsaPrepared,withCsaAttemptLock} from "./csa-pending-storage";

export type CsaSubmittedAttempt={requestCode:string;phase:"storage_blocked"|"preparing"|"prepared"|"exposed"|"in_flight"|"unresolved"|"rejected";rejectionCode?:string};
type RecoveryStorage=Parameters<typeof readCsaPendingSnapshot>[0];
export type CsaRecovery={snapshot:string|null;storageAvailable:boolean;error:boolean;cleanupError:boolean;official:CsaPurchaseStatus|null;open:CsaPurchaseStatus|null;memoryValue:CsaPurchaseStatus|null;durableValue:CsaPurchaseStatus|null;historical:CsaPurchaseStatus|null;verified:CsaPurchaseStatus|null;value:CsaPurchaseStatus|null;durable:CsaAttemptReference|null;attempts:CsaAttemptReference[];preparations:CsaAttemptReference[];rejections:CsaAttemptReference[];unresolvedCodes:string[];outcomes:Map<string,CsaPurchaseStatus|null>;inFlight:boolean};
function memoryEvidence(value:CsaSubmittedAttempt|null):CsaAttemptReference|null{
 if(!value||value.phase==="preparing"||value.phase==="storage_blocked")return null;
 return {requestCode:value.requestCode,phase:value.phase==="in_flight"||value.phase==="unresolved"?"submitted":value.phase,...(value.rejectionCode?{rejectionCode:value.rejectionCode}:{})};
}
export function isCsaOpen(value:CsaPurchaseStatus|null|undefined):boolean{return !!value&&["pending","payment_confirmed"].includes(value.status);}
/** One narrow read, each exact code once. Roles are independent even when one code has several roles. */
export async function readCsaRecovery(storage:RecoveryStorage|null,subject:string,locale:Locale,memory:CsaSubmittedAttempt|null=null,cached:CSAOverview|null=null,extraCode?:string):Promise<CsaRecovery>{
 let snapshot:string|null=null,storageAvailable=storage!==null,error=false,durable:CsaAttemptReference|null=null,hint:{requestCode:string}|null=null,officialCode:string|null=null;
 const outcomes=new Map<string,CsaPurchaseStatus|null>(),attempts:CsaAttemptReference[]=[];
 const local=memoryEvidence(memory);if(local)attempts.push(local);
 try{
  try{if(storage)snapshot=readCsaPendingSnapshot(storage,subject);}catch{storageAvailable=false;}
  durable=resolveCsaPaymentAttempt(snapshot,{subject});hint=resolveCsaPendingMemberReference(snapshot,{subject});
  if(durable){const index=attempts.findIndex(item=>item.requestCode===durable!.requestCode);if(index<0)attempts.push(durable);else attempts[index]=conservativeCsaAttempt(attempts[index],durable);}
  const overview=cached&&!attempts.some(item=>item.phase!=="cancelled")&&!extraCode?cached:await getCsaOverview(locale,{fresh:true});
  const open=overview.upcoming.filter(item=>item.kind==="purchase_request");
  if(open.length>1)throw Error("ambiguous_pending_purchase");
  officialCode=open[0]?.kind==="purchase_request"?open[0].requestCode??null:null;
  if(open.length&&!officialCode)throw Error("invalid_pending_purchase");
  const codes=[...new Set([officialCode,...attempts.filter(item=>item.phase!=="cancelled").map(item=>item.requestCode),hint?.requestCode,extraCode].filter((code):code is string=>!!code))];
  for(const code of codes)outcomes.set(code,await getOwnedCsaPurchaseStatus(code));
  if(officialCode&&!outcomes.get(officialCode))throw Error("pending_purchase_changed");
 }catch{error=true;}
 const official=officialCode?outcomes.get(officialCode)??null:null;
 const memoryValue=memory?outcomes.get(memory.requestCode)??null:null,durableValue=durable?outcomes.get(durable.requestCode)??null:null,historical=hint?outcomes.get(hint.requestCode)??null:null;
 const open=[official,durableValue,memoryValue,historical,...outcomes.values()].find(isCsaOpen)??null;
 const unresolvedCodes=attempts.filter(item=>item.phase==="submitted"&&!outcomes.get(item.requestCode)).map(item=>item.requestCode);
 const preparations=attempts.filter(item=>(item.phase==="prepared"||item.phase==="exposed")&&!outcomes.get(item.requestCode));
 const rejections=attempts.filter(item=>item.phase==="rejected"&&!outcomes.get(item.requestCode));
 const verified=durableValue??memoryValue;
 const value=open??durableValue??(memory&&historical&&historical.requestCode!==memory.requestCode?historical:memoryValue??official??historical);
 return {snapshot,storageAvailable,error:error||!storageAvailable,cleanupError:false,official,open,memoryValue,durableValue,historical,verified,value,durable,attempts,preparations,rejections,unresolvedCodes,outcomes,inFlight:memory?.phase==="in_flight"};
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
export function useCsaPendingPurchase(subject:string,submitted:CsaSubmittedAttempt|null=null){
 const auth=useAuth(),{ui,data,accountSessionKey}=useNFV();
 const session=auth.status==="authenticated"&&auth.session?.subject===subject&&accountSessionKey===subject?auth.session:null;
 const requestCode=submitted?.requestCode??null,phase=submitted?.phase??null,rejectionCode=submitted?.rejectionCode;
 const [attempt,setAttempt]=useState(0);
 const retry=useCallback(()=>setAttempt(value=>value+1),[]);
 const cached=ui.accountFetchState.csa==="ready"?data.csa:null;
 const [result,setResult]=useState<(CsaRecovery&{session:typeof session;attempt:number;cached:typeof cached;locale:typeof ui.locale;state:typeof ui.accountFetchState.csa;requestCode:typeof requestCode;phase:typeof phase;rejectionCode:typeof rejectionCode})|null>(null);
 const epoch=useRef(0),current=useRef(session);
 useEffect(()=>{clearGuestCsaPending(window);},[subject]);
 const primed=useRef<{session:typeof session;locale:Locale;code:string;value:CsaRecovery}|null>(null);
 useLayoutEffect(()=>{current.current=session;return()=>{current.current=null;};},[session]);
 useEffect(()=>{
  if(!session||phase==="preparing")return;
  const request=++epoch.current;let live=true;
  const active=()=>live&&request===epoch.current&&current.current===session;
  const read=async()=>{
   // Accessing the property itself may throw before any storage method is called.
   let storage:RecoveryStorage|null=null;
   try{storage=window.localStorage;}catch{/* Reconcile exact API evidence with storage unavailable. */}
   let seed:CsaRecovery|null=null;
   if(storage&&phase==="exposed"&&primed.current?.session===session&&primed.current.locale===ui.locale&&primed.current.code===requestCode){
    try{if(readCsaPendingSnapshot(storage,subject)===primed.current.value.snapshot)seed=primed.current.value;}catch{/* A failed current read must reconcile as unavailable. */}
    primed.current=null;
   }
   const outcome=seed??await readCsaRecovery(storage,subject,ui.locale,submitted,attempt===0?cached:null);
   if(!active())return;
   try{if(storage)await persistRecovery(storage,subject,outcome,active);}catch{outcome.cleanupError=true;}
   if(active())setResult({...outcome,session,attempt,cached,locale:ui.locale,state:ui.accountFetchState.csa,requestCode,phase,rejectionCode});
  };
  if(attempt===0&&ui.accountFetchState.csa==="loading"&&!requestCode)return()=>{live=false;};
  void read();return()=>{live=false;};
  // Read identity is expressed by primitives; submitted is reconstructed by those same fields.
 },[session,subject,ui.locale,ui.accountFetchState.csa,cached,attempt,requestCode,phase,rejectionCode,submitted]);
 useEffect(()=>{
  if(!subject)return;
  const changed=(event:StorageEvent)=>{if(event.key===null||event.key===CSA_PENDING_STORAGE_KEY||event.key===csaPendingStorageKey(subject))setAttempt(value=>value+1);};
  const restored=(event:PageTransitionEvent)=>{if(event.persisted)setAttempt(value=>value+1);};
  window.addEventListener("storage",changed);window.addEventListener("pageshow",restored);
  return()=>{window.removeEventListener("storage",changed);window.removeEventListener("pageshow",restored);};
 },[subject]);
 const primePrepared=(value:CsaRecovery,code:string,snapshot:string)=>{
  const exposed:CsaAttemptReference={requestCode:code,phase:"exposed"};
  primed.current={session,locale:ui.locale,code,value:{...value,snapshot,durable:exposed,attempts:[exposed],preparations:[exposed],rejections:[],unresolvedCodes:[],inFlight:false}};
 };
 const resolved=!!session&&result?.session===session&&result.attempt===attempt&&result.cached===cached&&result.locale===ui.locale&&result.state===ui.accountFetchState.csa&&result.requestCode===requestCode&&result.phase===phase&&result.rejectionCode===rejectionCode&&ui.accountFetchState.csa!=="loading";
 const reconciled=resolved&&!result.error,unresolved=resolved&&result.unresolvedCodes.length>0;
 return {primePrepared,outcomes:resolved?result.outcomes:new Map<string,CsaPurchaseStatus|null>(),snapshot:resolved?result.snapshot:null,storageAvailable:resolved?result.storageAvailable:undefined,ready:!subject||reconciled&&!result.cleanupError&&!unresolved&&!result.rejections.length&&!result.preparations.length&&!result.inFlight,reconciled,unresolved,error:resolved&&result.error,cleanupError:resolved&&result.cleanupError,value:resolved?result.value:null,official:resolved?result.official:null,open:resolved?result.open:null,memoryValue:resolved?result.memoryValue:null,durableValue:resolved?result.durableValue:null,verified:resolved?result.verified:null,historical:resolved?result.historical:null,rejected:resolved?result.rejections[0]??null:null,attempts:resolved?result.attempts:[],preparations:resolved?result.preparations:[],rejections:resolved?result.rejections:[],submittedRequestCodes:resolved?result.unresolvedCodes:[],readId:resolved?result:null,retry};
}
