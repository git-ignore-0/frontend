"use client";
import {PagedList} from "@/components/account/PagedList";
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {ActionLink,Button,DataState,Icon,Section,localized} from "@/components/UI";
import {downloadMembershipContract,saveContractPdf} from "@/account/csa-contract-pdf";
import {AccountApiError,isPublicAccessDenied} from "@/account/account-api";
import {capturePageSession,isPageSessionCurrent} from "@/auth/public-session-context";
import {useNFV} from "@/state/NFVContext";
import {copyText} from "@/data/account-copy";
import {AccountCsaRounds} from "@/screens/account-csa/AccountCsaRounds";
import {AccountCsaPlanSummary,AccountCsaUpcoming} from "@/screens/account-csa/AccountCsaUpcoming";
import {AccountCsaPurchaseHistory} from "@/screens/account-csa/AccountCsaPurchaseHistory";
import {csaLandingHref} from "@/lib/csa-navigation";
import {dateLabel} from "@/lib/format";
import type {CSAQuota,CSAUsage,Paged} from "@/types";

export function BenefitTransactionRow({title,meta="",action,badge,amount}:{title:string;meta?:string;action?:ReactNode;badge?:ReactNode;amount?:string}){
 return <article className="benefit-transaction"><div className="benefit-tx-main"><strong>{title||"—"}</strong><small>{meta}</small>{action}</div><div className="benefit-tx-end">{amount&&<strong>{amount}</strong>}{badge}</div></article>;
}
function BenefitSection({title,description,children,className=""}:{title:string;description?:string;children:ReactNode;className?:string}){
 return <Section title={title} description={description} className={`benefit-section ${className}`.trim()}>{children}</Section>;
}
function Empty({title,description,icon="leaf"}:{title:string;description?:string;icon?:string}){
 return <DataState title={title} description={description} icon={icon}/>;
}
export function QuotaRow({quota:q}:{quota:CSAQuota}){
 const {ui}=useNFV();
 const total=Math.max(0,Number(q.total)||0),remaining=Math.max(0,Number(q.remaining)||0),reserved=q.reserved,used=q.used,unit=ui.locale==="en"?(q.unitEn||q.unit||""):(q.unit||"");
 return <div className="csa-rights-row" role="row"><div className="csa-rights-product" role="cell"><strong>{localized(q as unknown as Record<string,unknown>,"productName",ui.locale)||q.name||"—"}</strong><small>{total} {unit} / {ui.locale==="en"?"cycle":"kỳ"}</small></div><div className="csa-rights-metric is-available" role="cell"><strong>{remaining}</strong><small className="mobile-only">{ui.locale==="en"?"Available":"Còn có thể đặt"}</small></div><div className="csa-rights-metric" role="cell"><strong>{reserved??"—"}</strong><small className="mobile-only">{ui.locale==="en"?"Ordering":"Đang đặt hàng"}</small></div><div className="csa-rights-metric" role="cell"><strong>{used??"—"}</strong><small className="mobile-only">{ui.locale==="en"?"Used":"Đã sử dụng"}</small></div></div>;
}
function MembershipContractButton({url,reference,locale,active}:{
 url:string;reference:string;locale:"vi"|"en";active:boolean;
}){
 const {refreshResource}=useNFV();
 const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useLayoutEffect(()=>{
  queueMicrotask(()=>{if(!pending.current)setBusy(false)});
  return ()=>{pending.current?.abort();pending.current=null};
 },[active,url,reference,locale]);
 const download=async()=>{
  if(!active||pending.current)return;
  const controller=new AbortController(),session=capturePageSession();
  pending.current=controller;setBusy(true);setFailed(false);
  const current=()=>pending.current===controller&&!controller.signal.aborted&&isPageSessionCurrent(session);
  try{
   const file=await downloadMembershipContract(url,reference,locale,controller.signal);
   if(current())saveContractPdf(file);
  }catch(error){
   if(!current())return;
   setFailed(true);
   if(isPublicAccessDenied(error)||error instanceof AccountApiError&&error.status===404)void refreshResource("csa");
  }finally{
   if(pending.current===controller){pending.current=null;setBusy(false);}
  }
 };
 return <div><Button small variant="outline" className="csa-contract-action" loading={busy} onClick={()=>void download()}><Icon name="file" size={14}/>{copyText(locale,"csa.viewContract")}</Button>{failed&&<p className="help-error" role="alert">{copyText(locale,"csa.trackerPdfUnavailable")}</p>}</div>;
}

/** My CSA. */
export function BenefitsView({active=true}:{active?:boolean}){
 const {data,ui,setData,setUI,call,act,refreshResource}=useNFV();const status=ui.accountFetchState.csa,overview=data.csa,c=overview?.active??overview?.frozen,upcoming=overview?.upcoming||[],scheduled=upcoming.filter(item=>item.kind==="membership");
 const [pageError,setPageError]=useState(false),historyEpoch=useRef(0);
 useEffect(()=>{historyEpoch.current+=1;if(window.location.hash==="#csa-points-history")document.getElementById("csa-points-history")?.scrollIntoView({block:"start"});return()=>{historyEpoch.current+=1}},[c?.id]);
 const L=(key:string,vars?:Record<string,string|number>)=>copyText(ui.locale,key,vars);
 const purchaseLabel=!c?.planName&&!upcoming.length?L("csa.explore"):c?.status==="ended"||c?.status==="revoked"?L("csa.registerAgain"):L("csa.managePurchase");
 const heading=<div className="csa-account-heading"><div><h2>{L("csa.title")}</h2><p>{L("navDesc.csa")}</p></div><ActionLink href={csaLandingHref(ui.locale,"packages")}>{purchaseLabel}</ActionLink></div>;
 if(!c?.planName)return <div className="benefits-page csa-benefits-page">{heading}<AccountCsaRounds active={active}/><AccountCsaUpcoming items={scheduled} locale={ui.locale}/><AccountCsaPurchaseHistory locale={ui.locale}/>{(!status||status==="loading")&&!overview?<section className="acc-section"><DataState kind="loading" title={L("state.loadingTitle")} description={L("state.loadingDesc")}/></section>:status==="error"?<section className="acc-section"><DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={{label:L("common.retry"),onClick:()=>void refreshResource("csa")}}/></section>:!upcoming.length&&<BenefitSection title={L("csa.noPackage")} description={L("csa.noPackageDesc")}><ActionLink variant="outline" href={csaLandingHref(ui.locale,"packages")}>{L("csa.explore")}</ActionLink></BenefitSection>}</div>;
 const quotas=c.quotas||[],usage=c.usage||c.history||[],contract=c.contract||{},page=c.pagination?.usage||{};
 const loadMore=async()=>{
  if(!page.nextCursor)return;
  const epoch=historyEpoch.current;
  const result=await act("page:csa",()=>call<Paged<CSAUsage>>("getCsaUsagePage",{cursor:page.nextCursor,limit:30}));
  if(epoch!==historyEpoch.current)return;
  if(!result||!result.items.length&&result.nextCursor===page.nextCursor){setPageError(true);return}
  setData(state=>{
   const overview=state.csa,field=overview?.active?"active":"frozen",active=overview?.[field];
   if(!overview||!active||active.id!==c.id)return state;
   const current=active.usage||active.history||[],known=new Set(current.map(item=>item.id));
   return {...state,csa:{...overview,[field]:{...active,usage:[...current,...result.items.filter(item=>!item.id||!known.has(item.id))],pagination:{...active.pagination,usage:{nextCursor:result.nextCursor,total:result.total}}}}};
  });
  setUI(state=>({...state,visible:{...state.visible,csa:(state.visible.csa||7)+7}}));setPageError(false);
 };

 return <div className="benefits-page csa-benefits-page">{heading}<AccountCsaRounds active={active}/><AccountCsaUpcoming items={scheduled} locale={ui.locale}/><AccountCsaPurchaseHistory locale={ui.locale}/>
   {overview?.active&&overview?.frozen&&<BenefitSection title={ui.locale==="vi"?"Gói đã đóng băng":"Frozen membership"}><AccountCsaPlanSummary planName={overview.frozen.planName} statusLabel={ui.locale==="vi"?"Đã đóng băng":"Frozen"} statusTone="processing" locale={ui.locale} startDate={overview.frozen.startDate} endDate={overview.frozen.endDate} extensionEndDate={overview.frozen.extensionEndDate}/>{overview.frozen.contract?.number&&<div className="csa-contract-inline"><span className="csa-meta-key">{L("csa.contract")}</span><strong>{overview.frozen.contract.number}</strong></div>}{overview.frozen.contract?.downloadUrl&&overview.frozen.contract.number&&<MembershipContractButton key={overview.frozen.id} url={overview.frozen.contract.downloadUrl} reference={overview.frozen.contract.number} locale={ui.locale} active={active}/>}</BenefitSection>}
   <BenefitSection title={c.status==="frozen"?(ui.locale==="vi"?"Gói đã đóng băng":"Frozen membership"):L("csa.currentPlan")} className="csa-current-section"><AccountCsaPlanSummary planName={localized(c as unknown as Record<string,unknown>,"planName",ui.locale)||L("csa.current")} statusLabel={c.status==="frozen"?(ui.locale==="vi"?"Đã đóng băng":"Frozen"):L("csa."+c.status)} statusTone={c.status==="frozen"?"processing":"completed"} locale={ui.locale} durationMonths={c.durationMonths} amount={c.totalPriceVnd} startDate={c.startDate} endDate={c.endDate} extensionEndDate={c.extensionEndDate}/><div className="csa-contract-inline"><div className="csa-contract-meta"><span className="csa-meta-key">{L("csa.contract")}</span><strong>{contract.number||L("csa.contractPending")}</strong>{contract.signedAt&&<span className="csa-contract-subtle">{L("csa.signed")} {dateLabel(contract.signedAt)}</span>}</div>{contract.downloadUrl&&contract.number?<MembershipContractButton key={c.id} url={contract.downloadUrl} reference={contract.number} locale={ui.locale} active={active}/>:<Button small variant="outline" className="csa-contract-action" disabled><Icon name="file" size={14}/>{L("csa.viewContract")}</Button>}</div>{c.status!=="frozen"&&(quotas.length?<div className="csa-rights" role="table" aria-label={L("csa.quota")}><div className="csa-rights-header" role="row"><span role="columnheader">{ui.locale==="en"?"Produce group":"Nhóm nông sản"}</span><span role="columnheader">{ui.locale==="en"?"Available":"Còn có thể đặt"}</span><span role="columnheader">{ui.locale==="en"?"Ordering":"Đang đặt hàng"}</span><span role="columnheader">{ui.locale==="en"?"Used":"Đã sử dụng"}</span></div>{quotas.map((q,i)=><QuotaRow quota={q} key={i}/>)}</div>:<Empty title={L("csa.noQuota")}/>)}</BenefitSection>
   <BenefitSection title={L("csa.usage")}><div id="csa-points-history" className="benefit-history-host csa-history-footer"><PagedList kind="csa" items={usage} emptyTitle={L("csa.noUsage")} nextCursor={page.nextCursor} total={page.nextCursor?null:usage.length} pending={ui.busyKeys.includes("page:csa")} failed={pageError} onMore={()=>void loadMore()} render={(u,i)=><CsaPointHistoryRow key={u.id||i} usage={u}/>}/></div></BenefitSection>
 </div>;
}
function CsaPointHistoryRow({usage:u}:{usage:CSAUsage}){
 const {ui,navigate}=useNFV(),reversed=u.status==="reversed";
 const unit=ui.locale==="en"?(u.unitEn||u.unit||""):(u.unit||"");
 return <BenefitTransactionRow title={localized(u as unknown as Record<string,unknown>,"productName",ui.locale)||u.productName||"—"} meta={dateLabel(u.date)} action={u.orderId?<button type="button" className="acc-text-link" onClick={()=>navigate("order-detail",{productId:u.orderId,tab:"csa"})}>{copyText(ui.locale,"csa.viewOrder")}<Icon name="chev" size={13}/></button>:undefined} amount={`${reversed?"":"−"}${u.quantity} ${unit}`} badge={reversed?<span className="acc-status neutral">{ui.locale==="vi"?"Đã hoàn điểm":"Points restored"}</span>:undefined}/>;
}
