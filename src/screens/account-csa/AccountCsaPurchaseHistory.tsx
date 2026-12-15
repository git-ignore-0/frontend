"use client";

import {useEffect,useState} from "react";
import {ActionLink,Button,DataState,Section} from "@/components/UI";
import {getCsaPurchaseRequests,type CsaPurchaseRequest} from "@/account/csa-service";
import {copyText} from "@/data/account-copy";
import {csaRequestHref} from "@/lib/csa-navigation";
import type {Locale} from "@/types";
import {AccountCsaPlanSummary} from "./AccountCsaUpcoming";
import {csaRequestStatusView} from "./csa-request-status";

type History={items:CsaPurchaseRequest[];nextCursor:string|null;status:"idle"|"loading"|"ready"|"error"};

/** Every purchase request, open or closed, fetched only once the section is opened. */
export function AccountCsaPurchaseHistory({locale}:{locale:Locale}){
  const L=(key:string)=>copyText(locale,key);
  const [expanded,setExpanded]=useState(false),[history,setHistory]=useState<History>({items:[],nextCursor:null,status:"idle"});
  const [cursor,setCursor]=useState<string|null>(null),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(!expanded)return;
    let active=true;
    getCsaPurchaseRequests(cursor)
      .then(page=>{if(active)setHistory(value=>({items:[...(cursor?value.items:[]),...page.items],nextCursor:page.nextCursor??null,status:"ready"}));})
      .catch(()=>{if(active)setHistory(value=>({...value,status:"error"}));});
    return()=>{active=false;};
  },[expanded,cursor,attempt]);
  const contentId="csa-purchase-history",loading=history.status==="idle"||history.status==="loading";
  return <Section title={L("csa.request.historyTitle")} className={`benefit-section csa-upcoming-section ${expanded?"is-expanded":"is-collapsed"}`}
    actions={<Button small variant="outline" aria-expanded={expanded} aria-controls={contentId} onClick={()=>setExpanded(value=>!value)}>{L(expanded?"csa.request.hideHistory":"csa.request.showHistory")}</Button>}>
    {expanded&&<div id={contentId} className="csa-upcoming-list">
      {history.items.map(request=>{
        const view=csaRequestStatusView(request);
        return <article key={request.id} className="csa-upcoming-item">
          <AccountCsaPlanSummary planName={request.packageName} statusLabel={L(view.labelKey)} statusTone={view.tone} locale={locale}
            durationMonths={request.durationMonths} amount={request.amount} requestCode={request.requestCode}/>
          <div className="csa-purchase-actions"><ActionLink small variant={request.status==="pending"?"primary":"outline"} href={csaRequestHref(request.requestCode,locale)}>{L(request.status==="pending"?"csa.request.viewAndPay":"csa.request.viewDetail")}</ActionLink></div>
        </article>;
      })}
      {loading&&<DataState kind="loading" title={L("state.loadingTitle")}/>}
      {history.status==="error"&&<DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={{label:L("common.retry"),onClick:()=>{setHistory(value=>({...value,status:"loading"}));setAttempt(value=>value+1);}}}/>}
      {history.status==="ready"&&!history.items.length&&!history.nextCursor&&<p className="muted">{L("csa.request.historyEmpty")}</p>}
      {history.status==="ready"&&history.nextCursor&&<Button variant="outline" onClick={()=>{setHistory(value=>({...value,status:"loading"}));setCursor(history.nextCursor);}}>{L("csa.request.loadMore")}</Button>}
    </div>}
  </Section>;
}
