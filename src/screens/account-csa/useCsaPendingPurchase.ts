"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {useAuth} from "@/auth/AuthProvider";
import {useNFV} from "@/state/NFVContext";
import {getCsaOverview,getOwnedCsaPurchaseStatus,type CsaPurchaseStatus} from "@/account/csa-service";
import {CSA_PENDING_STORAGE_KEY,csaPendingStorageKey,readCsaPendingSnapshot,resolveCsaPendingMemberReference,resolveCsaPaymentAttempt,type CsaAttemptReference,discardCsaPending,clearGuestCsaPending,saveCsaPending} from "./csa-pending-storage";

export type CsaSubmittedAttempt={requestCode:string;phase:"storage_blocked"|"prepared"|"in_flight"|"unresolved"|"rejected";rejectionCode?:string};
type RecoveryResult={value:CsaPurchaseStatus|null;official:CsaPurchaseStatus|null;verified:CsaPurchaseStatus|null;historical:CsaPurchaseStatus|null;attempts:CsaAttemptReference[];unresolvedCodes:string[];rejected:CsaAttemptReference|null;storageUnavailable:boolean;error:boolean};
/** Overview discovers open requests; an exact dispatched attempt needs independent reconciliation. */
export function useCsaPendingPurchase(subject:string,submitted:CsaSubmittedAttempt|null=null){
 const auth=useAuth(),{ui,data,accountSessionKey}=useNFV();
 const session=auth.status==="authenticated"&&auth.session?.subject===subject&&accountSessionKey===subject?auth.session:null;
 const requestCode=submitted?.requestCode??null,phase=submitted?.phase??null,rejectionCode=submitted?.rejectionCode;
 const inFlight=phase==="in_flight";
 const [attempt,setAttempt]=useState(0),[result,setResult]=useState<(RecoveryResult & {session:typeof session;attempt:number;cached:typeof data.csa;locale:typeof ui.locale;state:typeof ui.accountFetchState.csa;requestCode:typeof requestCode;phase:typeof phase;rejectionCode:typeof rejectionCode})|null>(null);
 const epoch=useRef(0),current=useRef(session);
 useLayoutEffect(()=>{current.current=session;return()=>{current.current=null;};},[session]);
 const cached=ui.accountFetchState.csa==="ready"?data.csa:null;
 useEffect(()=>{
  if(!session)return;
  const request=++epoch.current;let live=true;
  const active=()=>live&&request===epoch.current&&current.current===session;
  const read=async()=>{
   let storageUnavailable=false;
   const attempts:CsaAttemptReference[]=requestCode&&phase&&phase!=="storage_blocked"?[{requestCode,phase:phase==="prepared"?"prepared":phase==="rejected"?"rejected":"submitted",...(rejectionCode?{rejectionCode}:{})}]:[];
   const finish=(outcome:Omit<RecoveryResult,"storageUnavailable">)=>{if(active())setResult({session,attempt,cached,locale:ui.locale,state:ui.accountFetchState.csa,requestCode,phase,rejectionCode,storageUnavailable,...outcome});};
   try{
    let raw:string|null=null;
    try{clearGuestCsaPending(window);}catch{/* Guest cleanup cannot suppress readable owner evidence. */}
    try{raw=readCsaPendingSnapshot(window.localStorage,subject);}catch{storageUnavailable=true;}
    const storedSubmitted=resolveCsaPaymentAttempt(raw,{subject});
    const reference=resolveCsaPendingMemberReference(raw,{subject});
    if(storedSubmitted&&!attempts.some(item=>item.requestCode===storedSubmitted.requestCode))attempts.push(storedSubmitted);
    const submittedCodes=attempts.map(item=>item.requestCode);
    const overview=attempt===0&&cached&&!submittedCodes.length?cached:await getCsaOverview(ui.locale,{fresh:attempt>0||!!submittedCodes.length});
    if(!active())return;
    const open=overview.upcoming.filter(item=>item.kind==="purchase_request");
    if(open.length>1)throw Error("ambiguous_pending_purchase");
    const official=open[0]?.kind==="purchase_request"?open[0].requestCode:null;
    if(open.length&&!official)throw Error("invalid_pending_purchase");
    if(storageUnavailable&&!requestCode&&!official)throw Error("pending_storage_unavailable");
    const codes=[...new Set([official,...submittedCodes,reference?.requestCode].filter((code):code is string=>!!code))];
    const outcomes=new Map<string,CsaPurchaseStatus|null>();
    for(const code of codes){outcomes.set(code,await getOwnedCsaPurchaseStatus(code));if(!active())return;}
    if(official&&!outcomes.get(official))throw Error("pending_purchase_changed");
    const unresolvedCodes=attempts.filter(item=>item.phase!=="rejected"&&!outcomes.get(item.requestCode)).map(item=>item.requestCode);
    // No elapsed time or early 404 fences an earlier dispatch or settles a bank transfer.
    if(inFlight&&requestCode&&!unresolvedCodes.includes(requestCode))unresolvedCodes.push(requestCode);
    const officialValue=(official?outcomes.get(official):null)??null;
    const verified=submittedCodes.map(code=>outcomes.get(code)).find(Boolean)??null;
    const historical=(reference?outcomes.get(reference.requestCode):null)??null;
    const rejected=attempts.find(item=>item.phase==="rejected"&&!outcomes.get(item.requestCode))??null;
    const value=officialValue??verified??historical;
    try{
     if(value)saveCsaPending(window.localStorage,subject,value,raw,!inFlight&&storedSubmitted&&outcomes.get(storedSubmitted.requestCode)?storedSubmitted.requestCode:undefined);
     else if(reference&&!submittedCodes.length)discardCsaPending(window.localStorage,{subject},reference.requestCode,raw);
    }catch{/* A verified owner result remains usable; unsaved attempt metadata never implies absence. */}
    finish({value,official:officialValue,verified,historical,attempts,unresolvedCodes,rejected,error:false});
   }catch{finish({value:null,official:null,verified:null,historical:null,attempts,unresolvedCodes:attempts.filter(item=>item.phase!=="rejected").map(item=>item.requestCode),rejected:attempts.find(item=>item.phase==="rejected")??null,error:true});}
  };
  if(attempt===0&&ui.accountFetchState.csa==="loading"&&!requestCode)return()=>{live=false;};
  void read();return()=>{live=false;};
 },[session,subject,ui.locale,ui.accountFetchState.csa,cached,attempt,requestCode,phase,rejectionCode,inFlight]);
 useEffect(()=>{
  if(!subject)return;
  const changed=(event:StorageEvent)=>{if(event.key===null||event.key===CSA_PENDING_STORAGE_KEY||event.key===csaPendingStorageKey(subject))setAttempt(value=>value+1);};
  const restored=(event:PageTransitionEvent)=>{if(event.persisted)setAttempt(value=>value+1);};
  window.addEventListener("storage",changed);window.addEventListener("pageshow",restored);
  return()=>{window.removeEventListener("storage",changed);window.removeEventListener("pageshow",restored);};
 },[subject]);
 const resolved=!!session&&result?.session===session&&result.attempt===attempt&&result.cached===cached&&result.locale===ui.locale&&result.state===ui.accountFetchState.csa&&result.requestCode===requestCode&&result.phase===phase&&result.rejectionCode===rejectionCode&&ui.accountFetchState.csa!=="loading";
 const reconciled=resolved&&!result.error,unresolved=resolved&&result.unresolvedCodes.length>0;
 return {storageAvailable:resolved&&!result.storageUnavailable,ready:!subject||reconciled&&!unresolved&&!result.rejected&&!inFlight,reconciled,unresolved,error:resolved&&result.error,value:resolved?result.value:null,official:resolved?result.official:null,verified:resolved?result.verified:null,historical:resolved?result.historical:null,rejected:resolved?result.rejected:null,attempts:resolved?result.attempts:[],submittedRequestCodes:resolved?result.unresolvedCodes:[],readId:resolved?result:null,retry:()=>setAttempt(value=>value+1)};
}
