"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {useAuth} from "@/auth/AuthProvider";
import {useNFV} from "@/state/NFVContext";
import {getCsaOverview,getOwnedCsaPurchaseStatus,type CsaPurchaseStatus} from "@/account/csa-service";
import {CSA_PENDING_STORAGE_KEY,csaPendingStorageKey,readCsaPendingSnapshot,resolveCsaPendingMemberReference,discardCsaPending,clearGuestCsaPending,saveCsaPending} from "./csa-pending-storage";

/** Overview absence is authoritative; storage alone never grants ownership or absence. */
export function useCsaPendingPurchase(subject:string){
 const auth=useAuth(),{ui,data,accountSessionKey}=useNFV();
 const session=auth.status==="authenticated"&&auth.session?.subject===subject&&accountSessionKey===subject?auth.session:null;
 const [attempt,setAttempt]=useState(0),[result,setResult]=useState<{session:typeof session;attempt:number;cached:typeof data.csa;locale:typeof ui.locale;state:typeof ui.accountFetchState.csa;value:CsaPurchaseStatus|null;error:boolean}|null>(null);
 const epoch=useRef(0),current=useRef(session);
 useLayoutEffect(()=>{current.current=session;return()=>{current.current=null;};},[session]);
 const cached=ui.accountFetchState.csa==="ready"?data.csa:null;
 useEffect(()=>{
  if(!session)return;
  const request=++epoch.current;let live=true;
  const active=()=>live&&request===epoch.current&&current.current===session;
  const read=async()=>{
   try{
    let raw:string|null=null;
    try{clearGuestCsaPending(window);raw=readCsaPendingSnapshot(window.localStorage,subject);}catch{/* Official overview works without browser storage. */}
    const overview=attempt===0&&cached?cached:await getCsaOverview(ui.locale,{fresh:attempt>0});
    if(!active())return;
    const open=overview.upcoming.filter(item=>item.kind==="purchase_request");
    if(open.length>1)throw Error("ambiguous_pending_purchase");
    const code=open[0]?.kind==="purchase_request"?open[0].requestCode:null;
    const reference=resolveCsaPendingMemberReference(raw,{subject});
    let value:CsaPurchaseStatus|null=null;
    if(open.length&&!code)throw Error("invalid_pending_purchase");
    if(code){
     value=await getOwnedCsaPurchaseStatus(code);
     if(!value)throw Error("pending_purchase_changed");
    }else if(reference){value=await getOwnedCsaPurchaseStatus(reference.requestCode);}
    if(!active())return;
    try{
     if(value)saveCsaPending(window.localStorage,subject,value,raw);
     else if(reference)discardCsaPending(window.localStorage,{subject},reference.requestCode,raw);
    }catch{/* The verified response is authoritative even if persistence fails. */}
    setResult({session,attempt,cached,locale:ui.locale,state:ui.accountFetchState.csa,value,error:false});
   }catch{if(active())setResult({session,attempt,cached,locale:ui.locale,state:ui.accountFetchState.csa,value:null,error:true});}
  };
  // NFV's same-owner initial overview is already in flight; reuse its completed read.
  if(attempt===0&&ui.accountFetchState.csa==="loading")return()=>{live=false;};
  void read();return()=>{live=false;};
 },[session,subject,ui.locale,ui.accountFetchState.csa,cached,attempt]);
 useEffect(()=>{
  if(!subject)return;
  const changed=(event:StorageEvent)=>{if(event.key===null||event.key===CSA_PENDING_STORAGE_KEY||event.key===csaPendingStorageKey(subject))setAttempt(value=>value+1);};
  const restored=(event:PageTransitionEvent)=>{if(event.persisted)setAttempt(value=>value+1);};
  window.addEventListener("storage",changed);window.addEventListener("pageshow",restored);
  return()=>{window.removeEventListener("storage",changed);window.removeEventListener("pageshow",restored);};
 },[subject]);
 const resolved=!!session&&result?.session===session&&result.attempt===attempt&&result.cached===cached&&result.locale===ui.locale&&result.state===ui.accountFetchState.csa&&ui.accountFetchState.csa!=="loading";
 return {ready:!subject||resolved&&!result.error,error:resolved&&result.error,value:resolved?result.value:null,readId:resolved?result:null,retry:()=>setAttempt(value=>value+1)};
}
