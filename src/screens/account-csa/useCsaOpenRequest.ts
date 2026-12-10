"use client";

import {useCallback,useEffect,useState} from "react";
import {getCsaOverview} from "@/account/csa-service";
import type {CSAUpcoming,Locale} from "@/types";

/** The member's one unfinished purchase request, if any. A failed lookup leaves the server's own single-request rule in charge. */
export function useCsaOpenRequest(enabled:boolean,locale:Locale){
  const [request,setRequest]=useState<CSAUpcoming|null>(null),[dismissed,setDismissed]=useState(false),[reloads,setReloads]=useState(0);
  useEffect(()=>{
    if(!enabled)return;
    let active=true;
    getCsaOverview(locale,{fresh:true})
      .then(overview=>{if(active)setRequest(overview.upcoming.find(item=>item.kind==="purchase_request"&&!!item.requestCode)??null);})
      .catch(()=>{});
    return()=>{active=false;};
  },[enabled,locale,reloads]);
  const reopen=useCallback(()=>{setDismissed(false);setReloads(value=>value+1);},[]);
  return {request:enabled?request:null,visible:enabled&&!!request&&!dismissed,dismiss:()=>setDismissed(true),reopen};
}
