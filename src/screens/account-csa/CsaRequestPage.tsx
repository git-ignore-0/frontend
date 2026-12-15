"use client";

import {useEffect,useState,type ReactNode} from "react";
import {AuthGate} from "@/components/auth/AuthGate";
import {BankTransferPanel} from "@/components/BankTransferPanel";
import {ActionLink,Button,DataState,Icon,Section} from "@/components/UI";
import {cancelCsaPurchaseRequest,getCsaPurchaseRequest,reportCsaPayment,type CsaPurchaseRequest} from "@/account/csa-service";
import {copyText} from "@/data/account-copy";
import {formatDateTime} from "@/lib/date-format";
import {csaAccountHref,csaPurchaseHref} from "@/lib/csa-navigation";
import {csaMoney} from "@/screens/csa/csa-packages-model";
import type {Locale} from "@/types";
import {AccountCsaPlanSummary} from "./AccountCsaUpcoming";
import {CsaPurchaseSteps} from "./CsaPurchaseSteps";
import {csaRequestStatusView} from "./csa-request-status";

type Loaded={kind:"loading"}|{kind:"error"}|{kind:"missing"}|{kind:"ready";request:CsaPurchaseRequest};
type Action="report"|"cancel";

function PaymentPanel({request,locale}:{request:CsaPurchaseRequest;locale:Locale}){
  const L=(key:string)=>copyText(locale,key),{payment}=request;
  if(!payment)return null;
  const installment=request.paymentType==="installment";
  return <>
    <p className="csa-purchase-intro">{L("csa.request.payInstruction")}</p>
    <BankTransferPanel payment={payment} formatAmount={amount=>csaMoney(amount,locale)}
      total={installment?{label:request.coupon?L("csa.request.totalPayable"):L("csa.contractTotal"),value:csaMoney(request.customerPayableTotal??request.amount,locale)}:undefined}
      labels={{bank:L("csa.bank"),account:L("csa.accountNumber"),name:L("csa.accountName"),content:L("csa.transferContent"),
        amount:L(installment?"csa.firstPayment":"csa.paymentAmount"),copyAccount:L("csa.copyAccountNumber"),
        copyContent:L("csa.copyTransferContent"),copied:L("csa.copied"),qrAlt:L("csa.qrAlt"),qrFailed:L("csa.qrUnavailable")}}/>
    {request.expiresAt&&<p className="csa-request-expiry">{L("csa.request.expiresAt")}: {formatDateTime(request.expiresAt)}</p>}
  </>;
}

type ViewProps={
  request:CsaPurchaseRequest;locale:Locale;busy:Action|"";asking:boolean;error:boolean;
  onReport:()=>void;onAskCancel:()=>void;onConfirmCancel:()=>void;onKeep:()=>void;
};

/** Presentation only: what the request is, how to pay it, and the actions the server still allows. */
export function CsaRequestView({request,locale,busy,asking,error,onReport,onAskCancel,onConfirmCancel,onKeep}:ViewProps){
  const L=(key:string)=>copyText(locale,key),view=csaRequestStatusView(request);
  const cancelled=request.status==="expired"&&request.expiredReason==="customer_cancelled";
  const note=request.status==="payment_confirmed"?L("csa.request.reportedNote")
    :request.status==="approved"?L("csa.approvedScheduledDescription")
    :request.status==="rejected"?L("csa.rejectedDescription")
    :cancelled?L("csa.request.cancelledNote"):request.status==="expired"?L("csa.expiredDescription"):"";
  const open=request.status==="pending"||request.status==="payment_confirmed";
  return <div className="benefits-page csa-account-package-selection">
    {open&&<CsaPurchaseSteps locale={locale} current={request.status==="pending"?"payment":"done"}/>}
  <Section title={request.packageName} className="benefit-section csa-purchase-step">
    <AccountCsaPlanSummary planName={request.packageName} statusLabel={L(view.labelKey)} statusTone={view.tone}
      locale={locale} durationMonths={request.durationMonths} amount={request.amount} requestCode={request.requestCode}/>
    {request.status==="rejected"&&request.rejectionReason&&<p className="csa-notice">{L("csa.rejectionReason")}: {request.rejectionReason}</p>}
    {note&&<div className="csa-notice csa-condensed">{note}</div>}
    {request.status==="pending"&&<PaymentPanel request={request} locale={locale}/>}
    {error&&<p className="help-error" role="alert">{L("csa.request.actionFailed")}</p>}
    {asking&&<p className="csa-notice" role="alert">{L("csa.request.cancelAsk")}</p>}
    <div className="csa-purchase-actions">
      {request.allowedActions.includes("confirm_payment")&&!asking&&<Button loading={busy==="report"} disabled={!!busy} onClick={onReport}>{L("csa.request.iTransferred")}</Button>}
      {request.allowedActions.includes("cancel")&&(asking
        ?<><Button variant="outline" loading={busy==="cancel"} disabled={!!busy} onClick={onConfirmCancel}>{L("csa.request.cancelConfirm")}</Button>
          <Button variant="plain" disabled={!!busy} onClick={onKeep}>{L("csa.request.keep")}</Button></>
        :<Button variant="outline" disabled={!!busy} onClick={onAskCancel}>{L("csa.request.cancel")}</Button>)}
      {(request.status==="rejected"||request.status==="expired")&&<ActionLink href={csaPurchaseHref(locale)}>{L("csa.request.buyAgain")}</ActionLink>}
      <ActionLink variant="outline" href={csaAccountHref(locale)}>{L("csa.viewMyCsa")}</ActionLink>
    </div>
  </Section>
  </div>;
}

function RequestDetail({requestCode,locale}:{requestCode:string;locale:Locale}){
  const L=(key:string)=>copyText(locale,key);
  const [loaded,setLoaded]=useState<Loaded>({kind:"loading"}),[reload,setReload]=useState(0);
  const [busy,setBusy]=useState<Action|"">(""),[error,setError]=useState(false),[asking,setAsking]=useState(false);
  useEffect(()=>{
    let active=true;
    getCsaPurchaseRequest(requestCode)
      .then(request=>{if(active)setLoaded(request?{kind:"ready",request}:{kind:"missing"});})
      .catch(()=>{if(active)setLoaded({kind:"error"});});
    return()=>{active=false;};
  },[requestCode,reload]);
  const shell=(body:ReactNode)=><main className="main-content csa-public-flow csa-purchase-page account-tab-csa"><div className="container csa-public-flow-shell">
    <div className="csa-public-flow-head"><ActionLink variant="plain" href={csaAccountHref(locale)}><Icon name="back" size={16}/>{L("csa.request.backToCsa")}</ActionLink><h1>{L("csa.request.title")}</h1></div>{body}
  </div></main>;
  if(loaded.kind==="loading")return shell(<DataState kind="loading" title={L("state.loadingTitle")}/>);
  if(loaded.kind==="error")return shell(<DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={{label:L("common.retry"),onClick:()=>{setLoaded({kind:"loading"});setReload(value=>value+1);}}}/>);
  if(loaded.kind==="missing")return shell(<DataState title={L("csa.request.notFound")} icon="leaf"/>);
  const {request}=loaded;
  const run=async(action:Action,task:()=>Promise<void>)=>{
    setBusy(action);setError(false);
    try{await task();}catch{setError(true);}
    // The server decides what is still allowed, so show its current answer after every attempt.
    setAsking(false);setBusy("");setReload(value=>value+1);
  };
  return shell(<CsaRequestView request={request} locale={locale} busy={busy} asking={asking} error={error}
    onReport={()=>void run("report",()=>reportCsaPayment(request.id))} onAskCancel={()=>setAsking(true)} onKeep={()=>setAsking(false)}
    onConfirmCancel={()=>void run("cancel",()=>cancelCsaPurchaseRequest(request.requestCode))}/>);
}

export function CsaRequestPage(props:{requestCode:string;locale:Locale}){
  return <AuthGate><RequestDetail key={`${props.requestCode}:${props.locale}`} {...props}/></AuthGate>;
}
