"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {useAuth} from "@/auth/AuthProvider";
import {useNFV} from "@/state/NFVContext";
import {getCsaOverview,getOwnedCsaPurchaseStatus,type CsaPurchaseStatus} from "@/account/csa-service";
import {CSA_PENDING_STORAGE_KEY,csaPendingStorageKey,readCsaPendingSnapshot,resolveCsaPendingMemberReference,resolveCsaSubmittedReference,discardCsaPending,clearGuestCsaPending,saveCsaPending} from "./csa-pending-storage";

export type CsaSubmittedAttempt={requestCode:string;inFlight:boolean};
/** Overview discovers open requests; an exact dispatched attempt needs independent reconciliation. */
export function useCsaPendingPurchase(subject:string,submitted:CsaSubmittedAttempt|null=null){
 const auth=useAuth(),{ui,data,accountSessionKey}=useNFV();
 const session=auth.status==="authenticated"&&auth.session?.subject===subject&&accountSessionKey===subject?auth.session:null;
 const requestCode=submitted?.requestCode??null,inFlight=submitted?.inFlight??false;
 const [attempt,setAttempt]=useState(0),[result,setResult]=useState<{session:typeof session;attempt:number;cached:typeof data.csa;locale:typeof ui.locale;state:typeof ui.accountFetchState.csa;requestCode:typeof requestCode;inFlight:boolean;value:CsaPurchaseStatus|null;unresolvedCodes:string[];error:boolean}|null>(null);
 const epoch=useRef(0),current=useRef(session);
 useLayoutEffect(()=>{current.current=session;return()=>{current.current=null;};},[session]);
 const cached=ui.accountFetchState.csa==="ready"?data.csa:null;
 useEffect(()=>{
  if(!session)return;
  const request=++epoch.current;let live=true;
  const active=()=>live&&request===epoch.current&&current.current===session;
  const read=async()=>{
   try{
    let raw:string|null=null,storageUnavailable=false;
    try{clearGuestCsaPending(window);}catch{/* Guest cleanup cannot suppress readable owner evidence. */}
    try{raw=readCsaPendingSnapshot(window.localStorage,subject);}catch{storageUnavailable=true;}
    const storedSubmitted=resolveCsaSubmittedReference(raw,{subject});
    const reference=resolveCsaPendingMemberReference(raw,{subject});
    const submittedCodes=[...new Set([requestCode,storedSubmitted?.requestCode].filter((code):code is string=>!!code))];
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
    const unresolvedCodes=submittedCodes.filter(code=>!outcomes.get(code));
    // A dispatched request can still commit after early GET absence, even past quote expiry.
    // No Backend receipt/barrier currently proves definitive non-creation.
    if(inFlight&&requestCode&&!unresolvedCodes.includes(requestCode))unresolvedCodes.push(requestCode);
    const value=(official?outcomes.get(official):null)??submittedCodes.map(code=>outcomes.get(code)).find(Boolean)??(reference?outcomes.get(reference.requestCode):null)??null;
    try{
     if(value)saveCsaPending(window.localStorage,subject,value,raw,!inFlight&&storedSubmitted&&outcomes.get(storedSubmitted.requestCode)?storedSubmitted.requestCode:undefined);
     else if(reference&&!submittedCodes.length)discardCsaPending(window.localStorage,{subject},reference.requestCode,raw);
    }catch{/* Storage is optional; it never turns unresolved dispatch into safe absence. */}
    setResult({session,attempt,cached,locale:ui.locale,state:ui.accountFetchState.csa,requestCode,inFlight,value,unresolvedCodes,error:false});
   }catch{if(active())setResult({session,attempt,cached,locale:ui.locale,state:ui.accountFetchState.csa,requestCode,inFlight,value:null,unresolvedCodes:[],error:true});}
  };
  if(attempt===0&&ui.accountFetchState.csa==="loading"&&!requestCode)return()=>{live=false;};
  void read();return()=>{live=false;};
 },[session,subject,ui.locale,ui.accountFetchState.csa,cached,attempt,requestCode,inFlight]);
 useEffect(()=>{
  if(!subject)return;
  const changed=(event:StorageEvent)=>{if(event.key===null||event.key===CSA_PENDING_STORAGE_KEY||event.key===csaPendingStorageKey(subject))setAttempt(value=>value+1);};
  const restored=(event:PageTransitionEvent)=>{if(event.persisted)setAttempt(value=>value+1);};
  window.addEventListener("storage",changed);window.addEventListener("pageshow",restored);
  return()=>{window.removeEventListener("storage",changed);window.removeEventListener("pageshow",restored);};
 },[subject]);
 const resolved=!!session&&result?.session===session&&result.attempt===attempt&&result.cached===cached&&result.locale===ui.locale&&result.state===ui.accountFetchState.csa&&result.requestCode===requestCode&&result.inFlight===inFlight&&ui.accountFetchState.csa!=="loading";
 const reconciled=resolved&&!result.error,unresolved=reconciled&&result.unresolvedCodes.length>0;
 return {ready:!subject||reconciled&&!unresolved&&!inFlight,reconciled,unresolved,error:resolved&&result.error,value:resolved?result.value:null,submittedRequestCodes:resolved?result.unresolvedCodes:[],readId:resolved?result:null,retry:()=>setAttempt(value=>value+1)};
}
