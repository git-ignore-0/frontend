"use client";

import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {ActionLink,Button,DataState,Icon,MoneyLine,Section} from "@/components/UI";
import {DiscountCodeField} from "@/components/DiscountCodeField";
import {useCsaVoucher} from "./useCsaVoucher";
import {VOUCHER_COPY,couponErrorMessage} from "@/lib/voucher-copy";
import {siteAccountHref,siteAuthHref} from "@/auth/site-auth";
import {csaPurchaseHref,csaPurchaseAuthHref,parseCsaPurchaseQuery} from "@/lib/csa-navigation";
import {copyText} from "@/data/account-copy";
import {formatDate,formatDateTime} from "@/lib/date-format";
import {formatVietnamPhone} from "@/lib/phone-number";
import {useAuth} from "@/auth/AuthProvider";
import {capturePageSession,GUEST_SESSION_BINDING} from "@/auth/public-session-context";
import {AuthEntry} from "@/components/auth/AuthEntry";
import {checkoutAddressHref,checkoutContinuationForRoute,checkoutDestination,checkoutHasResume,checkoutRequiresMember,checkoutResumeHref,clearCheckoutResume,clearCheckoutContinuation,saveCheckoutContinuation,updateCheckoutContinuation,type CheckoutContinuation,type CsaContinuationDraft} from "@/account/checkout-continuation";
import {CHECKOUT_CONTINUATION_COPY} from "@/data/checkout-continuation-copy";
import type {CsaPurchaseConfirmation,CsaPurchaseStatus,CsaQuote,CsaVoucherPreview} from "@/account/csa-service";
import {AccountApiError,confirmCsaTransfer,createCsaPaymentQuote} from "@/account/csa-service";
import {BankTransferPanel} from "@/components/BankTransferPanel";
import {csaMoney,csaQuantity,type CsaPackage} from "@/screens/csa/csa-packages-model";
import {useCsaPackages} from "@/screens/csa/useCsaPackages";
import {useNFV} from "@/state/NFVContext";
import {
  changeCsaPackage,
  changeCsaPaymentPlan,
  changeCsaPriceOption,
  createCsaSelection,
  csaSelectionSummary,
  type CsaSelection,
} from "./csa-selection-model";
import {csaTermsAcceptanceKey,type CsaTermsDocument} from "./csa-terms-model";
import {useCsaTerms} from "./useCsaTerms";
import {csaAccountReview} from "./csa-account-review";
import {readCsaPendingSnapshot,resolveCsaSubmittedReference,discardCsaPending,saveCsaSubmitted} from "./csa-pending-storage";
import {useCsaPendingPurchase,type CsaSubmittedAttempt} from "./useCsaPendingPurchase";
import {SignInRequiredDialog} from "@/components/auth/SignInRequiredDialog";
import {ShippingAddressRequiredDialog} from "@/components/account/ShippingAddressRequiredDialog";
import type {Address,Profile} from "@/types";

type Locale="vi"|"en";

type ViewProps={
  locale:Locale;
  packages:CsaPackage[];
  selected:CsaSelection|null;
  onSelectPackage:(packageId:string)=>void;
  onSelectDuration:(packageId:string,priceOptionId:string)=>void;
  onSelectPayment:(paymentPlanId:string)=>void;
  onContinue?:()=>void;
  discounts?:ReactNode;
  voucher?:CsaVoucherPreview;
  canContinue?:boolean;
  notice?:ReactNode;
};

type PurchaseStep="choose"|"account"|"terms"|"payment"|"pending";

function Steps({locale,current}:{locale:Locale;current:PurchaseStep}){
  const L=(key:string)=>copyText(locale,key),steps:PurchaseStep[]=["choose","account","terms","payment"];
  const active=Math.max(0,steps.indexOf(current==="pending"?"payment":current));
  return <nav className="csa-buy-steps" aria-label={L("csa.stepsLabel")}>{steps.map((step,index)=><span key={step} className={`csa-buy-step ${index===active?"is-current":index<active?"is-done":""}`} aria-current={index===active?"step":undefined}><span className="index">{index<active?<Icon name="check" size={11}/>:index+1}</span><span>{L(`csa.step.${step}`)}</span></span>)}</nav>;
}

export function AccountCsaPendingSyncError({locale,onRetry}:{locale:Locale;onRetry:()=>void}){
  const L=(key:string)=>copyText(locale,key);
  return <Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-account-package-selection">
    <DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")}/>
    <div className="csa-purchase-actions">
      <Button variant="outline" onClick={onRetry}>{L("common.retry")}</Button>
    </div>
  </Section>;
}

type PurchaseSelectionProps={initialPackageId?:string;initialPackagePage?:number;initialSelection?:CsaSelection|null;initialSelectionInvalid?:boolean;initialSelectionResume?:boolean;trackerHref?:string;csaHref?:string};
export function AccountCsaPackageSelection(props:PurchaseSelectionProps={}){
 const auth=useAuth(),{accountSessionKey,ui}=useNFV();
 const pageSession=auth.status==="guest"?capturePageSession():null;
 const returnTo=typeof window!=="undefined"?checkoutDestination(`${window.location.pathname}${window.location.search}`):null;
 const currentHref=typeof window!=="undefined"?window.location.pathname+window.location.search:csaPurchaseHref(ui.locale,props.initialPackageId,props.initialPackagePage);
 const authContext=returnTo?parseCsaPurchaseQuery(new URL(returnTo,"https://checkout.invalid").searchParams):null;
 const memberReturnTo=authContext?.selection&&!authContext.resumeId?csaPurchaseAuthHref(ui.locale,authContext.selection,authContext.page):returnTo;
 if(checkoutRequiresMember(auth.status,currentHref,!!pageSession&&pageSession.binding!==GUEST_SESSION_BINDING))return <AuthEntry embedded locale={ui.locale} expired returnTo={memberReturnTo??csaPurchaseHref(ui.locale,props.initialPackageId,props.initialPackagePage)}/>;
 const subject=auth.session?.subject??auth.lastConfirmedSubject??"";
 const rechecking=auth.status==="checking"&&!!subject&&accountSessionKey===subject;
 const waiting=auth.status==="checking"||auth.status==="authenticated"&&accountSessionKey!==subject;
 const feedback=waiting?<DataState kind="loading" title={copyText(ui.locale,"state.loadingTitle")}/>
  :auth.status==="error"?<DataState kind="error" title={copyText(ui.locale,"state.failedTitle")} action={{label:copyText(ui.locale,"common.retry"),onClick:()=>void auth.refresh()}}/>:null;
 if(!subject&&feedback)return feedback;
 return <CsaPurchaseSession key={subject?`member:${subject}`:auth.status} {...props} subject={subject} feedback={feedback} rechecking={rechecking}/>;
}

export function CsaPurchaseSession({initialPackageId,initialPackagePage=1,initialSelection,initialSelectionInvalid=false,initialSelectionResume=false,trackerHref,csaHref,subject,feedback,rechecking}:PurchaseSelectionProps & {subject:string;feedback:ReactNode;rechecking:boolean}){
  const {ui,data,refreshResource,accountSessionKey}=useNFV(),auth=useAuth();
  const guestMode=!subject;
  const currentHref=typeof window!=="undefined"?window.location.pathname+window.location.search:csaPurchaseHref(ui.locale,initialPackageId,initialPackagePage);
  const actionBoundary=useRef<{auth:typeof auth;owner:string;resumeProblem:boolean}|null>(null);

  const address=data.shippingAddress??undefined;
  const addressState=ui.accountFetchState.address;
  const [resumeVersion,setResumeVersion]=useState(0),[resumeProblem,setResumeProblem]=useState(false);
  const continuation=useRef<CheckoutContinuation|null>(null),continuationRead=useRef("");
  const [continuationReady,setContinuationReady]=useState("");
  const [continuationError,setContinuationError]=useState(""),[invalidSelection,setInvalidSelection]=useState(initialSelectionInvalid);
  useLayoutEffect(()=>{actionBoundary.current={auth,owner:accountSessionKey,resumeProblem};return()=>{actionBoundary.current=null;};},[auth,accountSessionKey,resumeProblem]);
  const canPurchase=()=>{
    const boundary=actionBoundary.current;if(!boundary||boundary.resumeProblem)return false;
    const current=boundary.auth,href=window.location.pathname+window.location.search;
    const binding=current.status==="guest"?capturePageSession():null;
    if(checkoutRequiresMember(current.status,href,!!binding&&binding.binding!==GUEST_SESSION_BINDING))return false;
    const allowed=!guestMode&&current.status==="authenticated"&&current.session?.subject===subject&&boundary.owner===subject;
    if(!allowed)return false;
    if(checkoutHasResume(href))try{
      if(!continuation.current||checkoutContinuationForRoute(window.sessionStorage,subject,href)?.id!==continuation.current.id){
        continuation.current=null;setContinuationReady("");setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);clearCheckoutResume(window);return false;
      }
    }catch{setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);return false;}
    return true;
  };
  const {status,page,retry}=useCsaPackages(ui.locale,initialPackagePage);
  useEffect(()=>{
    const returned=(event:PageTransitionEvent)=>{if(event.persisted){continuationRead.current="";setContinuationReady("");setResumeVersion(value=>value+1);retry();}};
    window.addEventListener("pageshow",returned);return()=>window.removeEventListener("pageshow",returned);
  },[retry]);
  const packages=page?.data;
  const [selected,setSelected]=useState<CsaSelection|null>(initialSelection??null);
  // Explicit selections never silently fall back to a different option or plan.
  const candidate=selected??(!invalidSelection?createCsaSelection(packages??[],initialPackageId):null);
  const current=csaSelectionSummary(packages??[],candidate)?candidate:null;
  const [dialog,setDialog]=useState<"auth"|"address"|null>(null),triggerRef=useRef<HTMLElement|null>(null);
  const [returnedSelection,setReturnedSelection]=useState(false);
  const exactHref=current?csaPurchaseHref(ui.locale,current.packageId,initialPackagePage,current):csaPurchaseHref(ui.locale,initialPackageId,initialPackagePage);
  const authReturnHref=current?csaPurchaseAuthHref(ui.locale,current,initialPackagePage):exactHref;
  const [submitted,setSubmitted]=useState<CsaSubmittedAttempt|null>(null);
  const [submittedQuote,setSubmittedQuote]=useState<CsaQuote|null>(null);
  const pending=useCsaPendingPurchase(subject,submitted);
  const financialAttempt=useRef<CsaSubmittedAttempt|null>(null),pendingBoundary=useRef<typeof pending|null>(null);
  useLayoutEffect(()=>{pendingBoundary.current=pending;return()=>{pendingBoundary.current=null;};},[pending]);
  const voucher=useCsaVoucher(current,ui.locale);
  const [step,setStep]=useState<PurchaseStep>("choose");
  const [quote,setQuote]=useState<CsaQuote|null>(null);
  const [confirmation,setConfirmation]=useState<{value:CsaPurchaseConfirmation;readId:typeof pending.readId}|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [termsAcceptance,setTermsAcceptance]=useState<{documentKey:string;keys:string[];submitted:boolean}>({documentKey:"",keys:[],submitted:false});
  const [dismissedRequestCode,setDismissedRequestCode]=useState("");
  const [uncertain,setUncertain]=useState(false);
  const terms=useCsaTerms(ui.locale,step==="terms"&&(!feedback||rechecking));
  const termsDocumentKey=terms.document?csaTermsAcceptanceKey(terms.document):"";
  const acceptedTerms=termsAcceptance.documentKey===termsDocumentKey?termsAcceptance.keys:[];
  const termsSubmitted=termsAcceptance.documentKey===termsDocumentKey&&termsAcceptance.submitted;
  const activeQuote=useRef<CsaQuote|null>(null);
  useLayoutEffect(()=>{activeQuote.current=step==="payment"?quote:null;return()=>{activeQuote.current=null;};},[step,quote]);
  const confirmingRef=useRef(false),quoteSubmitting=useRef(false),generation=useRef(0),mounted=useRef(false);
  // Official confirmations retain the existing owner lifetime across a transient session check.
  useLayoutEffect(()=>{mounted.current=true;generation.current+=1;return()=>{mounted.current=false;generation.current+=1}},[]);
  const verifiedSession=useRef(auth.session);
  useEffect(()=>{
    if(auth.status!=="authenticated"||verifiedSession.current?.subject===auth.session?.subject&&verifiedSession.current?.binding===auth.session?.binding)return;
    generation.current+=1;quoteSubmitting.current=false;activeQuote.current=null;
    let active=true;
    queueMicrotask(()=>{if(!active)return;
      verifiedSession.current=auth.session;setBusy(confirmingRef.current);setQuote(null);setSubmittedQuote(null);
      setTermsAcceptance({documentKey:"",keys:[],submitted:false});
      setStep(value=>value==="payment"||value==="terms"?"account":value);
    });return()=>{active=false;};
  },[auth.status,auth.session]);
  const L=(key:string)=>copyText(ui.locale,key);
  const pendingOwner={subject};
  const officialRequest=pending.value??(confirmation&&(!pending.reconciled||pending.readId===confirmation.readId)?confirmation.value:null);
  const visibleRequest=officialRequest?.requestCode===dismissedRequestCode?null:officialRequest;
  const hasPersistedRequest=!!subject&&!pending.ready;
  const captureTrigger=()=>{triggerRef.current=document.activeElement instanceof HTMLElement?document.activeElement:null;};
  const openAddressDialog=()=>{captureTrigger();setDialog("address");};
  useEffect(()=>{
    const changed=()=>{
      const unresolved=confirmingRef.current;
      generation.current+=1;quoteSubmitting.current=false;activeQuote.current=null;setBusy(unresolved);
      if(unresolved){setUncertain(true);pending.retry();}
      const parsed=parseCsaPurchaseQuery(window.location.search);
      if(!parsed.invalid&&parsed.page!==initialPackagePage){window.location.reload();return;}
      const restored=parsed.selection??(!parsed.invalid?createCsaSelection(packages??[],parsed.packageId):null);
      setSelected(restored);setInvalidSelection(parsed.invalid||!restored);setQuote(null);
      setTermsAcceptance({documentKey:"",keys:[],submitted:false});setStep("choose");setDialog(null);
    };
    window.addEventListener("popstate",changed);return()=>window.removeEventListener("popstate",changed);
  },[initialPackagePage,packages]);
  useEffect(()=>{
    const context=parseCsaPurchaseQuery(window.location.search);
    if(context.proceed&&!returnedSelection)return;
    if(!current||feedback||invalidSelection||checkoutHasResume(window.location.pathname+window.location.search)||window.location.pathname+window.location.search===exactHref)return;
    window.history.replaceState(window.history.state,"",exactHref);
  },[exactHref,current,feedback,invalidSelection,returnedSelection]);
  useEffect(()=>{
    if(!initialSelectionResume||returnedSelection||guestMode||feedback||pending.error)return;
    const official=!!visibleRequest&&pending.reconciled;
    const invalid=status==="ready"&&(!current||invalidSelection);
    const review=pending.ready&&status==="ready"&&addressState==="ready"&&!!current;
    if(!official&&!invalid&&!review)return;
    let active=true;
    queueMicrotask(()=>{if(!active)return;
      setReturnedSelection(true);
      // Consume only after an authoritative outcome or actual review transition.
      const url=new URL(window.location.pathname+window.location.search,"https://checkout.invalid");
      url.searchParams.delete("continue");window.history.replaceState(window.history.state,"",url.pathname+url.search);
      if(official)return;
      if(invalid){setInvalidSelection(true);setStep("choose");return;}
      setStep("account");
      if(!csaAccountReview(address).complete&&data.profile.name.trim()&&data.profile.phone.trim())setDialog("address");
    });return()=>{active=false;};
  },[initialSelectionResume,returnedSelection,guestMode,feedback,pending.ready,pending.reconciled,pending.error,visibleRequest,status,addressState,current,invalidSelection,address,data.profile]);
  useEffect(()=>{
    if(guestMode||feedback||auth.status!=="authenticated"||accountSessionKey!==subject||!visibleRequest)return;
    try{
      const saved=continuation.current??checkoutContinuationForRoute(window.sessionStorage,subject,currentHref);
      if(saved)clearCheckoutContinuation(window.sessionStorage,saved);
      if(checkoutHasResume(currentHref))clearCheckoutResume(window);
    }catch{/* Editable storage must never block official recovery. */}
    continuation.current=null;
    let active=true;queueMicrotask(()=>{if(active)setContinuationReady("");});
    return()=>{active=false;};
  },[guestMode,feedback,auth.status,accountSessionKey,subject,hasPersistedRequest,visibleRequest,currentHref]);
  useEffect(()=>{
    if(guestMode||feedback||auth.status!=="authenticated"||accountSessionKey!==subject||status!=="ready"||!packages||hasPersistedRequest||pending.error||visibleRequest)return;
    const href=currentHref;
    if(!checkoutHasResume(href))return;
    const identity=JSON.stringify([subject,href,resumeVersion]);if(continuationRead.current===identity)return;
    let active=true;
    queueMicrotask(()=>{if(!active)return;
    continuationRead.current=identity;
    try{
      const saved=checkoutContinuationForRoute(window.sessionStorage,subject,`${window.location.pathname}${window.location.search}`);
      if(!saved||saved.draft.kind!=="csa"){continuation.current=null;setContinuationReady("");setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);clearCheckoutResume(window);return;}
      if(!csaSelectionSummary(packages,saved.draft.selection)){
        clearCheckoutContinuation(window.sessionStorage,saved);clearCheckoutResume(window);setInvalidSelection(true);setStep("choose");return;
      }
      continuation.current=saved;setContinuationReady(saved.id);setSelected(saved.draft.selection);
      voucher.change(saved.draft.voucher);setQuote(null);setTermsAcceptance({documentKey:"",keys:[],submitted:false});setStep("account");
    }catch{setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
    });return()=>{active=false};
    // Read once after the official pending reference and current package page are known.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[guestMode,feedback,auth.status,accountSessionKey,subject,status,packages,hasPersistedRequest,pending.error,visibleRequest,ui.locale,resumeVersion,currentHref]);
  const editableDraft=current?JSON.stringify({kind:"csa",selection:current,voucher:voucher.code,stage:"account"} satisfies CsaContinuationDraft):"";
  useEffect(()=>{
    const saved=continuation.current;
    if(!saved||!selected||feedback||status!=="ready"||!packages||hasPersistedRequest||pending.error||visibleRequest||csaSelectionSummary(packages,selected))return;
    let active=true;
    queueMicrotask(()=>{if(!active)return;
      try{clearCheckoutContinuation(window.sessionStorage,saved);}catch{/* Invalid selections remain blocked even without storage. */}
      clearCheckoutResume(window);continuation.current=null;setContinuationReady("");setSelected(null);setQuote(null);setStep("choose");setInvalidSelection(true);
    });return()=>{active=false};
  },[selected,feedback,status,packages,hasPersistedRequest,pending.error,visibleRequest]);
  useEffect(()=>{
    const saved=continuation.current;
    if(!saved||saved.id!==continuationReady||feedback||auth.status!=="authenticated"||accountSessionKey!==subject||hasPersistedRequest||pending.error||visibleRequest||!editableDraft)return;
    let active=true;
    queueMicrotask(()=>{if(!active)return;
    try{
      const draft=JSON.parse(editableDraft) as CsaContinuationDraft,returnTo=csaPurchaseHref(ui.locale,draft.selection.packageId,initialPackagePage,draft.selection);
      if(updateCheckoutContinuation(window.sessionStorage,saved,draft,returnTo)){
        const href=checkoutResumeHref({...saved,returnTo});
        continuationRead.current=JSON.stringify([subject,href,resumeVersion]);
        window.history.replaceState(window.history.state,"",href);
      }
      else{continuation.current=null;setContinuationReady("");setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);clearCheckoutResume(window);}
    }catch{setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
    });return()=>{active=false};
  },[continuationReady,feedback,auth.status,accountSessionKey,subject,hasPersistedRequest,pending.error,visibleRequest,editableDraft,ui.locale,initialPackagePage,resumeVersion]);
  const openAccount=(core=false)=>{
    if(financialAttempt.current||!canPurchase()||guestMode||feedback||resumeProblem||auth.status!=="authenticated"||accountSessionKey!==subject||busy||quoteSubmitting.current||confirmingRef.current||hasPersistedRequest||pending.error||visibleRequest||!current)return;
    try{
      const saved=saveCheckoutContinuation(window.sessionStorage,{owner:subject,returnTo:csaPurchaseHref(ui.locale,current.packageId,initialPackagePage,current),draft:{kind:"csa",selection:current,voucher:voucher.code,stage:"account"}},crypto.randomUUID());
      continuation.current=saved;setContinuationReady(saved.id);
      continuationRead.current=JSON.stringify([subject,checkoutResumeHref(saved),resumeVersion]);
      window.history.replaceState(window.history.state,"",checkoutResumeHref(saved));
      window.location.assign(core?siteAccountHref(ui.locale,checkoutResumeHref(saved)):checkoutAddressHref(saved));
    }catch{setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
  };
  const dismissRequest=(requestCode:string)=>{
    if(confirmingRef.current||pending.unresolved||!pending.ready||!visibleRequest||!["approved","rejected","expired"].includes(visibleRequest.status))return;
    try{
      const raw=readCsaPendingSnapshot(window.localStorage,subject);
      if(resolveCsaSubmittedReference(raw,pendingOwner)){pending.retry();return;}
      discardCsaPending(window.localStorage,pendingOwner,requestCode,raw);
    }catch{/* In-memory terminal dismissal still works; failed persistence is not durable. */}
    financialAttempt.current=null;setConfirmation(null);setSubmitted(null);setSubmittedQuote(null);setDismissedRequestCode(requestCode);
    setQuote(null);setTermsAcceptance({documentKey:"",keys:[],submitted:false});setStep("choose");
    setUncertain(false);setError("");setContinuationError("");setResumeProblem(false);
  };
  const overlays=dialog==="auth"&&guestMode?<SignInRequiredDialog locale={ui.locale} returnTo={authReturnHref} returnRef={triggerRef} onClose={()=>setDialog(null)}/>
    :dialog==="address"&&!guestMode&&!feedback?<ShippingAddressRequiredDialog locale={ui.locale} returnRef={triggerRef} onClose={()=>setDialog(null)} onEditAddress={()=>openAccount()}/>:null;
  const proceed=()=>{
    if(!current||invalidSelection||!voucher.ready||voucher.loading||feedback)return;
    if(guestMode){captureTrigger();setDialog("auth");return;}
    if(financialAttempt.current||!canPurchase()||!pendingBoundary.current?.ready||pending.error)return;
    setStep("account");
    if(addressState==="ready"&&!csaAccountReview(address).complete&&data.profile.name.trim()&&data.profile.phone.trim())openAddressDialog();
  };

  const confirmTransfer=async(paymentQuote:CsaQuote)=>{
    const recovery=pendingBoundary.current;
    const replay=recovery?.reconciled&&recovery.unresolved&&recovery.submittedRequestCodes.length>0&&recovery.submittedRequestCodes.every(code=>code===paymentQuote.requestCode);
    if(!financialAttempt.current&&activeQuote.current!==paymentQuote)return;
    if(recovery?.value&&recovery.value.requestCode!==dismissedRequestCode)return;
    if(!recovery||(!recovery.ready&&!replay)||recovery.error||!canPurchase()||resumeProblem||confirmingRef.current||financialAttempt.current&&financialAttempt.current.requestCode!==paymentQuote.requestCode)return;
    if(csaQuoteExpired(paymentQuote.expiresAt)){setUncertain(true);pending.retry();return;}
    // Persist exact identity before HTTP dispatch. Storage failure retains the current-document attempt.
    try{
      const raw=readCsaPendingSnapshot(window.localStorage,subject);
      if(!saveCsaSubmitted(window.localStorage,subject,paymentQuote.requestCode,raw)){setUncertain(true);pending.retry();return;}
    }catch{/* Durable reload recovery is unavailable; in-memory reconciliation remains mandatory. */}
    confirmingRef.current=true;financialAttempt.current={requestCode:paymentQuote.requestCode,inFlight:true};setSubmitted(financialAttempt.current);setSubmittedQuote(paymentQuote);
    setBusy(true);setError("");
    try{
      const result=await confirmCsaTransfer(paymentQuote.quoteToken);
      if(!mounted.current)return;
      if(result.requestCode!==paymentQuote.requestCode)throw new AccountApiError("invalid_response",502);
      try{
        if(continuation.current)clearCheckoutContinuation(window.sessionStorage,continuation.current);
        if(checkoutHasResume(window.location.pathname+window.location.search))clearCheckoutResume(window);
      }catch{/* Financial reconciliation never depends on editable continuation storage. */}
      continuation.current=null;setContinuationReady("");
      setConfirmation({value:result,readId:pending.readId});setStep("pending");
    }catch(value){
      if(!mounted.current)return;
      setError(value instanceof Error?value.message:"request_failed");setUncertain(true);
    }finally{
      // Editable navigation cannot settle a dispatched HTTP request.
      confirmingRef.current=false;
      if(mounted.current){financialAttempt.current={requestCode:paymentQuote.requestCode,inFlight:false};setSubmitted(financialAttempt.current);setBusy(false);pending.retry();}
    }
  };
  const replayQuote=submittedQuote&&!csaQuoteExpired(submittedQuote.expiresAt)&&pending.reconciled&&pending.unresolved&&pending.submittedRequestCodes.every(code=>code===submittedQuote.requestCode)?submittedQuote:null;
  // Keep the public package picker visible while verification blocks member data and checkout actions.
  const showPackagesWhileChecking=rechecking&&step==="choose"&&!confirmation&&!pending.value;
  if(feedback&&!showPackagesWhileChecking)return feedback;
  if(subject&&pending.error)return <AccountCsaPendingSyncError locale={ui.locale} onRetry={pending.retry}/>;
  if(visibleRequest)return <AccountCsaPendingStep locale={ui.locale} confirmation={visibleRequest} trackerHref={trackerHref} csaHref={csaHref} onRetryRecovery={pending.unresolved&&!submitted?.inFlight?pending.retry:undefined} onDismiss={pending.ready&&!submitted?.inFlight&&!pending.unresolved&&["approved","rejected","expired"].includes(visibleRequest.status)?()=>dismissRequest(visibleRequest.requestCode):undefined}/>;
  if(submitted?.inFlight)return <Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-account-package-selection"><DataState kind="loading" title={L("state.loadingTitle")}/></Section>;
  if(pending.unresolved)return <Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-account-package-selection"><DataState kind="error" title={L("state.failedTitle")} description={L("csa.submittedUnresolved")} action={{label:L("common.retry"),onClick:pending.retry}}/>{replayQuote&&<Button onClick={()=>void confirmTransfer(replayQuote)}>{L("csa.confirmTransfer")}</Button>}</Section>;
  if(hasPersistedRequest&&!showPackagesWhileChecking)return <Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-account-package-selection"><DataState kind="loading" title={L("state.loadingTitle")}/></Section>;
  if(uncertain)return <Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-account-package-selection"><DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={{label:L("common.retry"),onClick:pending.retry}}/>{pending.ready&&!submitted&&quote&&!csaQuoteExpired(quote.expiresAt)&&<Button onClick={()=>{setUncertain(false);setStep("payment");}}>{L("csa.confirmTransfer")}</Button>}{pending.ready&&!submitted&&(!quote||csaQuoteExpired(quote.expiresAt))&&<Button onClick={()=>{setUncertain(false);setQuote(null);setStep("account");setTermsAcceptance({documentKey:"",keys:[],submitted:false});}}>{L("csa.back")}</Button>}</Section>;
  if(resumeProblem)return <DataState kind="error" title={continuationError||CHECKOUT_CONTINUATION_COPY[ui.locale].expired} action={{label:CHECKOUT_CONTINUATION_COPY[ui.locale].restart,onClick:()=>{clearCheckoutResume(window);setResumeProblem(false);setContinuationError("");setStep("choose");}}}/>;
  if(status==="loading")return <Section title={L("csa.selectionTitle")} className="benefit-section csa-account-package-selection"><DataState kind="loading" title={L("state.loadingTitle")} description={L("csa.selectionLoading")}/></Section>;
  if(status==="error")return <Section title={L("csa.selectionTitle")} className="benefit-section csa-account-package-selection"><DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={{label:L("common.retry"),onClick:retry}}/></Section>;
  if(!packages?.length)return <Section title={L("csa.selectionTitle")} className="benefit-section csa-account-package-selection"><DataState title={L("csa.noPackagesAvailable")} description={L("csa.noPackagesAvailableDesc")} icon="leaf"/></Section>;

  const back=()=>{activeQuote.current=null;if(step==="payment"&&quote&&csaQuoteExpired(quote.expiresAt)){setUncertain(true);pending.retry();return;}setError("");setStep(step==="account"?"choose":step==="terms"?"account":"terms");};
  const discounts=<DiscountCodeField id="csaDiscountCode" locale={ui.locale} value={guestMode||feedback?"":voucher.code} disabled={guestMode||!!feedback} loading={!feedback&&voucher.loading} applyDisabled={!current} error={feedback?undefined:voucher.error} signInHref={guestMode?siteAuthHref("login",ui.locale,authReturnHref):undefined} onChange={voucher.change} onClear={voucher.clear} onApply={()=>void voucher.apply()}/>;
  if(step==="account")return <><AccountCsaAccountStep locale={ui.locale} profile={data.profile} address={address} addressLoading={addressState!=="ready"&&addressState!=="error"} addressError={addressState==="error"} onRetryAddress={()=>void refreshResource("address")} onEditAddress={openAddressDialog} onEditProfile={()=>openAccount(true)} discounts={continuationReady&&voucher.code?discounts:undefined} canContinue={voucher.ready&&!voucher.loading} error={continuationError} onBack={back} onContinue={()=>{if(!financialAttempt.current&&canPurchase()&&pendingBoundary.current?.ready&&addressState==="ready"&&csaAccountReview(address).complete)setStep("terms");}}/>{overlays}</>;

  if(step==="terms"){
    const document=terms.document;
    const updateAcceptance=(update:(keys:string[])=>string[],submitted=termsSubmitted)=>{if(!document)return;setTermsAcceptance({documentKey:csaTermsAcceptanceKey(document),keys:update(acceptedTerms),submitted});};
    const toggle=(id:string,checked:boolean)=>{setError("");updateAcceptance(keys=>checked?[...new Set([...keys,id])]:keys.filter(item=>item!==id));};
    const accepted=Boolean(document&&document.content.sections.every(section=>acceptedTerms.includes(section.key)));
    const createQuote=async()=>{
      updateAcceptance(keys=>keys,true);
      setError("");
      if(confirmingRef.current||financialAttempt.current||!pendingBoundary.current?.ready||pending.error||!canPurchase()||resumeProblem||quoteSubmitting.current||!accepted||!current||!document)return;
      try{if(resolveCsaSubmittedReference(readCsaPendingSnapshot(window.localStorage,subject),{subject})){setUncertain(true);pending.retry();return;}}catch{/* Current-document financialAttempt remains authoritative without storage. */}
      if(addressState!=="ready"||!csaAccountReview(address).complete){setStep("account");return;}
      if(!voucher.ready||voucher.loading){setStep("choose");return;}
      const request=generation.current;
      quoteSubmitting.current=true;
      setBusy(true);
      try{
        const result=await createCsaPaymentQuote({...current,locale:ui.locale,termsVersion:document.version,termsHash:document.hash,...(voucher.applied?{couponCode:voucher.applied.coupon.code}:{})});
        if(request!==generation.current)return;
        if(voucher.applied&&(result.coupon?.discountAmount!==voucher.applied.coupon.discountAmount||result.coupon.customerPayableTotal!==voucher.applied.coupon.customerPayableTotal||JSON.stringify(result.summary)!==JSON.stringify(voucher.applied.summary))){
          voucher.invalidate(VOUCHER_COPY[ui.locale].changed);
          setStep("choose");
          return;
        }
        setQuote(result);
        setStep("payment");
      }catch(value){
        if(request!==generation.current)return;
        const code=value instanceof AccountApiError?value.code:value instanceof Error?value.message:"request_failed";
        if(code.startsWith("coupon_")){voucher.invalidate(couponErrorMessage(code,ui.locale,"csa"));setStep("choose");return;}
        setError(code);
        if(code==="csa_purchase_request_open_exists"){setUncertain(true);pending.retry();}
        if(code==="csa_purchase_auth_account_incomplete"){setQuote(null);setStep("account");void refreshResource("address");}
        if(code==="csa_purchase_terms_changed"){setTermsAcceptance({documentKey:"",keys:[],submitted:false});terms.retry();}
      }finally{
        if(request===generation.current){quoteSubmitting.current=false;setBusy(false);}
      }
    };
    return <AccountCsaTermsStep locale={ui.locale} status={terms.status} document={document} acceptedTerms={acceptedTerms} submitted={termsSubmitted} busy={busy} error={error} onToggle={toggle} onToggleAll={checked=>{setError("");updateAcceptance(()=>checked&&document?document.content.sections.map(section=>section.key):[]);}} onBack={back} onRetry={terms.retry} onCreatePayment={()=>void createQuote()}/>;
  }
  if(step==="payment"&&quote&&current){
      if(addressState==="loading")return <DataState kind="loading" title={L("state.loadingTitle")}/>;
      const addressMatches=addressState==="ready"&&csaAccountReview(address).complete&&
        !!address?.shippingAddressVersion&&address.shippingAddressVersion===quote.shippingAddressVersion&&
        !!address.updatedAt&&address.updatedAt===quote.shippingAddressUpdatedAt;
      if(!addressMatches||error==="csa_payment_quote_identity_mismatch")return <Section title={L("csa.paymentTitle")} className="benefit-section csa-purchase-step">
        <DataState kind="error" title={L("csa.quoteAddressChanged")} action={busy?undefined:{label:L("csa.reviewDeliveryAddress"),onClick:()=>{
          setQuote(null);setError("");setStep("account");void refreshResource("address");
        }}}/>
      </Section>;
    return <AccountCsaPaymentStep locale={ui.locale} quote={quote} busy={busy} error={error} onBack={back} onConfirm={()=>confirmTransfer(quote)}/>;
  }
  return <><Steps locale={ui.locale} current="choose"/><AccountCsaPackageSelectionView
    locale={ui.locale}
    packages={packages}
    selected={current}
    onSelectPackage={packageId=>{setInvalidSelection(false);setSelected(value=>{const active=value??current;return active?changeCsaPackage(packages,active,packageId):createCsaSelection(packages,packageId);});}}
    onSelectDuration={(packageId,priceOptionId)=>{setInvalidSelection(false);setSelected(value=>{
      const active=value??current;
      const base=active?changeCsaPackage(packages,active,packageId):createCsaSelection(packages,packageId);
      return base?changeCsaPriceOption(packages,base,priceOptionId):null;
    });}}
    onSelectPayment={paymentPlanId=>{setInvalidSelection(false);setSelected(value=>{const active=value??current;return active?changeCsaPaymentPlan(packages,active,paymentPlanId):value;});}}
    canContinue={!!current&&!feedback&&!invalidSelection&&voucher.ready&&!voucher.loading}
    voucher={feedback?undefined:voucher.applied}
    discounts={discounts}
    notice={(invalidSelection||status==="ready"&&!!selected&&!current||continuationError)&&<p className="help-error" role="alert">{invalidSelection||!!selected&&!current?CHECKOUT_CONTINUATION_COPY[ui.locale].invalidSelection:continuationError}</p>}
    onContinue={feedback?undefined:proceed}
  />{overlays}</>;
}

export function AccountCsaAccountStep({locale,profile,address,addressLoading=false,addressError=false,onRetryAddress,onEditAddress,onEditProfile,discounts,canContinue=true,error,onBack,onContinue}:{locale:Locale;profile:Pick<Profile,"email"|"name"|"phone">;address?:Address;addressLoading?:boolean;addressError?:boolean;onRetryAddress?:()=>void;onEditAddress:()=>void;onEditProfile:()=>void;discounts?:ReactNode;canContinue?:boolean;error?:string;onBack:()=>void;onContinue:()=>void}){
  const L=(key:string)=>copyText(locale,key),review=csaAccountReview(address);
  const missingContact=address?(!address.phone.trim()?"phone":!address.name.trim()?"name":null):!profile.phone.trim()?"phone":!profile.name.trim()?"name":null;
  return <div className="benefits-page csa-account-package-selection">
    <Steps locale={locale} current="account"/>
    <Section title={L("csa.accountTitle")} className="benefit-section csa-purchase-step">
      {addressLoading?<DataState kind="loading" title={L("state.loadingTitle")} description={L("state.loadingDesc")}/>:addressError?<DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={onRetryAddress?{label:L("common.retry"),onClick:onRetryAddress}:undefined}/>:<>
        <p className="csa-purchase-intro">{L("csa.accountDescription")}</p>
        <div className="csa-status-line"><span className={`acc-status ${review.complete?"completed":"processing"}`}>{L("csa.signedIn")}</span><span className="muted">{L("csa.accountManaged")}</span></div>
        <div className="csa-profile-row"><span>{L("profile.name")}</span><strong>{address?.name||L("common.na")}</strong></div>
        <div className="csa-profile-row"><span>{L("profile.phone")}</span><strong>{formatVietnamPhone(address?.phone)||L("common.na")}</strong></div>
        <div className="csa-profile-row"><span>{L("profile.email")}</span><strong>{profile.email||L("profile.noEmail")}</strong></div>
        <div className="csa-profile-row"><span>{L("csa.deliveryAddress")}</span><strong>{review.addressLabel||L("common.na")}</strong></div>
        {!review.complete&&<p className="help-error" role="alert">{L(missingContact==="phone"?"profile.phoneMissing":missingContact==="name"?"profile.nameMissing":"csa.accountIncomplete")}</p>}
        {error&&<p className="help-error" role="alert">{error}</p>}{discounts}
        <div className="csa-purchase-actions">
          <Button variant="outline" onClick={onBack}><Icon name="back" size={16}/>{L("csa.back")}</Button>
          {review.complete?<Button disabled={!canContinue} onClick={onContinue}>{L("csa.continue")}<Icon name="arrow" size={16}/></Button>:missingContact?<Button onClick={onEditProfile}>{L(missingContact==="phone"?"profile.addPhone":"profile.addName")}</Button>:<Button onClick={onEditAddress}>{L("csa.editAccount")}</Button>}
        </div>
      </>}
    </Section>
  </div>;
}

type CsaTermsStepProps={
  locale:Locale;
  status:"loading"|"ready"|"error";
  document:CsaTermsDocument|null;
  acceptedTerms:string[];
  submitted:boolean;
  busy:boolean;
  error:string;
  onToggle:(key:string,checked:boolean)=>void;
  onToggleAll:(checked:boolean)=>void;
  onBack:()=>void;
  onRetry:()=>void;
  onCreatePayment:()=>void;
};

export function AccountCsaTermsStep({locale,status,document,acceptedTerms,submitted,busy,error,onToggle,onToggleAll,onBack,onRetry,onCreatePayment}:CsaTermsStepProps){
  const L=(key:string)=>copyText(locale,key);
  const sections=document?.content.sections??[];
  const accepted=sections.length>0&&sections.every(section=>acceptedTerms.includes(section.key));
  if(status==="loading")return <div className="benefits-page csa-account-package-selection"><Steps locale={locale} current="terms"/><Section title={L("csa.termsTitle")} className="benefit-section csa-purchase-step"><DataState kind="loading" title={L("state.loadingTitle")} description={L("csa.termsDescription")}/><div className="csa-purchase-actions"><Button variant="outline" onClick={onBack}><Icon name="back" size={16}/>{L("csa.back")}</Button></div></Section></div>;
  if(status==="error"||!document)return <div className="benefits-page csa-account-package-selection"><Steps locale={locale} current="terms"/><Section title={L("csa.termsTitle")} className="benefit-section csa-purchase-step"><DataState kind="error" title={L("csa.termsUnavailableTitle")} description={L("csa.termsUnavailableDesc")} action={{label:L("common.retry"),onClick:onRetry}}/><div className="csa-purchase-actions"><Button variant="outline" onClick={onBack}><Icon name="back" size={16}/>{L("csa.back")}</Button></div></Section></div>;
  const ids=sections.map(section=>`csa-term-${section.key}`);
  return <div className="benefits-page csa-account-package-selection"><Steps locale={locale} current="terms"/><Section title={document.content.title} description={L("csa.termsDescription")} className="benefit-section csa-purchase-step"><div className="csa-terms-list" role="group" aria-describedby={submitted&&!accepted?"csa-terms-error":undefined}>{sections.map(section=>{const id=`csa-term-${section.key}`,checked=acceptedTerms.includes(section.key);return <label className="csa-term-item" htmlFor={id} key={section.key}><input id={id} name="csa_program_term" type="checkbox" checked={checked} disabled={busy} aria-invalid={submitted&&!checked} onChange={event=>onToggle(section.key,event.target.checked)}/><span className="csa-term-copy">{section.heading&&<strong>{section.heading}</strong>}{section.paragraphs.map((paragraph,index)=><span key={index}>{paragraph}</span>)}</span></label>;})}<label className="csa-term-item csa-terms-all" htmlFor="csa-terms-all"><input id="csa-terms-all" type="checkbox" checked={accepted} disabled={busy} aria-controls={ids.join(" ")} onChange={event=>onToggleAll(event.target.checked)}/><strong>{L("csa.termsCheckAll")}</strong></label></div>{submitted&&!accepted&&<p className="help-error" id="csa-terms-error" role="alert">{L("csa.termsRequired")}</p>}{error&&<p className="help-error" role="alert">{L(csaPurchaseErrorKey(error))}</p>}<div className="csa-purchase-actions"><Button variant="outline" disabled={busy} onClick={onBack}><Icon name="back" size={16}/>{L("csa.back")}</Button><Button loading={busy} disabled={!accepted} onClick={onCreatePayment}>{L("csa.createPayment")}</Button></div></Section></div>;
}

function csaPurchaseErrorKey(code:string):string{
  if(code==="csa_purchase_auth_account_incomplete")return "csa.profileIncomplete";
  if(code==="csa_purchase_payment_unavailable")return "csa.paymentUnavailable";
  if(code==="csa_purchase_request_open_exists")return "csa.duplicateRequest";
  if(code==="csa_payment_quote_expired")return "csa.quoteExpiredError";
  if(code==="csa_purchase_terms_changed")return "csa.termsChanged";
  return "csa.purchaseError";
}

export function AccountCsaPackageSelectionView({locale,packages,selected,onSelectPackage,onSelectDuration,onSelectPayment,onContinue,discounts,voucher,canContinue=true,notice}:ViewProps){
  const L=(key:string,vars?:Record<string,string|number>)=>copyText(locale,key,vars);
  const summary=csaSelectionSummary(packages,selected);
  const selectedPackage=packages.find(item=>item.id===selected?.packageId);
  const selectedOption=selectedPackage?.price_options.find(option=>option.id===selected?.priceOptionId);
  const paymentChoices=selectedOption?.payment_plans??[];

  return <div className="benefits-page csa-account-package-selection">
    {notice}
    <Section title={L("csa.selectionTitle")} className="benefit-section csa-package-selection-section">
      <div className="v2-package-toolbar"><strong>{L("csa.choosePackage")}</strong><span className="v2-scroll-hint">{L("csa.swipeHint")} →</span></div>
      <div className="v2-plan-cards" aria-label={L("csa.choosePackage")}>
        {packages.map(item=>{
          const active=item.id===selected?.packageId;
          const option=active?item.price_options.find(candidate=>candidate.id===selected?.priceOptionId):item.price_options[0];
          return <article className={`v2-plan-card${active?" selected":""}`} key={item.id} data-csa-package-card={item.id}>
            <button type="button" className="v2-plan-head" aria-pressed={active} onClick={()=>onSelectPackage(item.id)}>
              <div className="v2-plan-headline"><div><h3>{item.name}</h3>{item.description&&<p>{item.description}</p>}</div>{active?<span className="v2-plan-selected"><Icon name="check" size={11}/>{L("csa.selected")}</span>:<span className="v2-plan-empty-check" aria-hidden="true"/>}</div>
            </button>
            <div className="csa-package-allocation-v2">
              <h4>{L("csa.includedQuota")}</h4>
              <ul>{item.items.map(product=>{
                const unit=locale==="en"?product.unit_label_en:product.unit_label_vi;
                return <li key={product.product_id}><span>{product.product_name}</span><strong>{csaQuantity(product.unit_size,product.quota_units,locale)} {unit}</strong></li>;
              })}</ul>
            </div>
            {!!item.price_options.length&&<div className="csa-package-price-options-v2" role="group" aria-label={L("csa.chooseDuration")}>
              <h4>{L("csa.chooseDuration")}</h4>
              <div className="v2-duration-list">{item.price_options.map(candidate=>{
                const durationSelected=active&&candidate.id===option?.id;
                return <button type="button" className={`v2-duration-option${durationSelected?" selected":""}`} key={candidate.id} aria-pressed={durationSelected} onClick={()=>onSelectDuration(item.id,candidate.id)}>
                  <span className="v2-duration-title"><strong>{L("csa.monthCount",{count:candidate.duration_months})}</strong>{durationSelected&&<span className="v2-duration-badge">{L("csa.selected")}</span>}</span>
                  <span className="v2-duration-prices"><span><small>{L("csa.monthlyPrice")}</small><b>{csaMoney(candidate.monthly_price_vnd,locale)}</b></span><span><small>{L("csa.packageTotal")}</small><b>{csaMoney(candidate.total_price_vnd,locale)}</b></span></span>
                </button>;
              })}</div>
            </div>}
          </article>;
        })}
      </div>

      {selectedOption&&<div className="v2-package-payment">
        <div className="v2-payment-head"><h3>{L("csa.choosePayment")}</h3><span>{selectedPackage?.name} · {L("csa.monthCount",{count:selectedOption.duration_months})}</span></div>
        <div className="payment-plan-list-v2" role="group" aria-label={L("csa.choosePayment")}>
          {paymentChoices.length?paymentChoices.map(plan=><button type="button" className={`payment-plan-choice-v2${plan.id===selected?.paymentPlanId?" selected":""}`} key={plan.id} aria-pressed={plan.id===selected?.paymentPlanId} onClick={()=>onSelectPayment(plan.id)}>
            <span className="v2-pay-radio" aria-hidden="true"/>
            <span className="v2-pay-body"><strong>{plan.name}</strong><small>{plan.payment_type==="installment"?L("csa.installmentDetail",{count:plan.installment_count,amount:csaMoney(plan.initial_payment_amount,locale)}):L("csa.fullPaymentDetail")}</small><b className="v2-pay-amount">{csaMoney(plan.initial_payment_amount,locale)}</b></span>
          </button>):<button type="button" aria-pressed="true" className="payment-plan-choice-v2 selected">
            <span className="v2-pay-radio" aria-hidden="true"/>
            <span className="v2-pay-body"><strong>{L("csa.fullPayment")}</strong><small>{L("csa.fullPaymentDetail")}</small><b className="v2-pay-amount">{csaMoney(selectedOption.total_price_vnd,locale)}</b></span>
          </button>}
        </div>
      </div>}

      {summary&&<div className="csa-selection-review" data-csa-selection-summary="true">
        <div className="csa-selection-review-details">
          {discounts}
          {voucher&&<div className="csa-selection-review-discount"><MoneyLine label={`${locale==="vi"?"Giảm giá":"Discount"} · ${voucher.coupon.code}`} value={`−${csaMoney(voucher.coupon.discountAmount,locale)}`}/></div>}
          <div className="csa-selection-review-total" aria-live="polite" aria-atomic="true">
            <MoneyLine label={locale==="vi"?"Tổng chuyển khoản":"Transfer total"} value={canContinue?csaMoney(voucher?.summary.initialPaymentAmount??summary.initialPaymentAmount,locale):"—"} large/>
          </div>
          <Button data-csa-continue="true" disabled={!onContinue||!canContinue} onClick={onContinue}><span>{L("csa.continue")}</span><Icon name="arrow" size={17}/></Button>
        </div>
      </div>}
    </Section>
  </div>;
}

export function csaQuoteExpired(expiresAt:string,now=Date.now()):boolean{
  const expiry=Date.parse(expiresAt);
  return !Number.isFinite(expiry)||expiry<=now;
}

export function csaVietQrImageUrl(quote:CsaQuote):string{
  const qr=quote.qr,payment=quote.payment;
  if(!/^\d{6}$/.test(qr.acqId)||!/^\d+$/.test(qr.accountNo)||!/^\d+$/.test(qr.amount)||!qr.accountName.trim()||!qr.addInfo.trim()||qr.acqId!==payment.bankCode||qr.accountNo!==payment.accountNumber||qr.accountName!==payment.accountName||qr.addInfo!==payment.transferContent||qr.amount!==payment.amount||qr.amount!==quote.summary.initialPaymentAmount)return "";
  const path=`${qr.acqId}-${qr.accountNo}-qr_only.png`;
  const query=new URLSearchParams({amount:qr.amount,addInfo:qr.addInfo,accountName:qr.accountName});
  return `https://img.vietqr.io/image/${path}?${query}`;
}

export function AccountCsaPaymentStep({locale,quote,busy,error,onBack,onConfirm}:{locale:Locale;quote:CsaQuote;busy:boolean;error:string;onBack:()=>void;onConfirm:()=>void}){
  const L=(key:string,vars?:Record<string,string|number>)=>copyText(locale,key,vars);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[]);
  const expired=csaQuoteExpired(quote.expiresAt,now);
  if(expired)return <div className="benefits-page csa-account-package-selection"><Steps locale={locale} current="payment"/><Section title={L("csa.paymentTitle")} className="benefit-section csa-purchase-step">
    <DataState kind="error" title={L("csa.quoteExpiredError")} action={busy?undefined:{label:L("csa.back"),onClick:onBack}}/>
  </Section></div>;
  const qrUrl=csaVietQrImageUrl(quote);
  const transferReady=Boolean(quote.payment.bankName&&quote.payment.accountNumber&&quote.payment.accountName&&quote.payment.transferContent&&quote.payment.amount===quote.summary.initialPaymentAmount);
  return <div className="benefits-page csa-account-package-selection"><Steps locale={locale} current="payment"/><Section title={L("csa.paymentTitle")} className="benefit-section csa-purchase-step"><BankTransferPanel qrUrl={qrUrl} bankName={quote.payment.bankName} accountNumber={quote.payment.accountNumber} accountName={quote.payment.accountName} transferContent={quote.payment.transferContent} amount={csaMoney(quote.payment.amount,locale)} busy={busy} total={quote.summary.paymentType==="installment"?{label:quote.coupon?(locale==="vi"?"Tổng cần thanh toán":"Total payable"):L("csa.contractTotal"),value:csaMoney(quote.coupon?.customerPayableTotal??quote.summary.totalAmount,locale)}:undefined} labels={{bank:L("csa.bank"),account:L("csa.accountNumber"),name:L("csa.accountName"),content:L("csa.transferContent"),amount:L(quote.summary.paymentType==="installment"?"csa.firstPayment":"csa.paymentAmount"),copyAccount:L("csa.copyAccountNumber"),copyContent:L("csa.copyTransferContent"),copied:L("csa.copied"),qrAlt:L("csa.qrAlt"),qrFailed:L("csa.qrUnavailable")}}/><p className="csa-quote-expiry">{L("csa.quoteExpires")}: {formatDateTime(quote.expiresAt)}</p>{error&&<p className="help-error" role="alert">{error.startsWith("coupon_")?couponErrorMessage(error,locale,"csa"):L(csaPurchaseErrorKey(error))}</p>}<div className="csa-purchase-actions"><Button variant="outline" disabled={busy} onClick={onBack}><Icon name="back" size={16}/>{L("csa.back")}</Button><Button loading={busy} disabled={busy||!transferReady} onClick={onConfirm}>{L("csa.confirmTransfer")}</Button></div></Section></div>;
}

export function AccountCsaPendingStep({locale,confirmation,onTrack,onDismiss,onRetryRecovery,trackerHref,csaHref}:{locale:Locale;confirmation:CsaPurchaseConfirmation|CsaPurchaseStatus;onTrack?:()=>void;onDismiss?:()=>void;onRetryRecovery?:()=>void;trackerHref?:string;csaHref?:string}){
  const L=(key:string,vars?:Record<string,string|number>)=>copyText(locale,key,vars);
  const approved=confirmation.status==="approved",rejected=confirmation.status==="rejected",expired=confirmation.status==="expired";
  const waiting=!approved&&!rejected&&!expired;
  const statusKey=approved?"csa.requestApproved":rejected?"csa.requestRejected":expired?"csa.requestExpired":"csa.pendingTitle";
  const descriptionKey=approved?"csa.approvedScheduledDescription":rejected?"csa.rejectedDescription":"csa.expiredDescription";
  const statusTone=approved?"completed":rejected||expired?"error":"processing";
  const tracker=confirmation as CsaPurchaseStatus;
  return <div className="benefits-page csa-account-package-selection"><Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-purchase-step"><div className="benefit-plan-title"><strong>{confirmation.packageName} · {L("csa.monthCount",{count:confirmation.durationMonths})}</strong><span className={`acc-status ${statusTone}`}>{L(statusKey)}</span></div>{waiting&&<div className="benefit-info-row"><span>{L("csa.requestCode")}</span><strong>{confirmation.requestCode}</strong></div>}{!waiting&&<><div className="benefit-detail-grid"><div className="benefit-info-row"><span>{L("csa.requestCode")}</span><strong>{confirmation.requestCode}</strong></div><div className="benefit-info-row"><span>{L("csa.paymentAmount")}</span><strong>{csaMoney(confirmation.initialPaymentAmount,locale)}</strong></div><div className="benefit-info-row"><span>{L("csa.paymentStatus")}</span><strong>{L(approved?"csa.requestApproved":rejected?"csa.requestRejected":"csa.requestExpired")}</strong></div>{approved&&tracker.membershipStartDate&&<div className="benefit-info-row"><span>{L("csa.membershipStarts")}</span><strong>{formatDate(tracker.membershipStartDate)}</strong></div>}{rejected&&tracker.rejectionReason&&<div className="benefit-info-row"><span>{L("csa.rejectionReason")}</span><strong>{tracker.rejectionReason}</strong></div>}</div><div className="csa-notice csa-condensed">{L(descriptionKey)}</div></>}{onRetryRecovery&&<DataState kind="error" title={L("state.failedTitle")} description={L("csa.submittedUnresolved")} action={{label:L("common.retry"),onClick:onRetryRecovery}}/>}{(onTrack||trackerHref||csaHref||onDismiss)&&<div className="csa-purchase-actions">{trackerHref?<ActionLink variant="outline" href={trackerHref}>{L("csa.openTracker")}</ActionLink>:onTrack&&<Button variant="outline" onClick={onTrack}>{L("csa.openTracker")}</Button>}{csaHref&&<ActionLink variant="outline" href={csaHref}>{L("csa.backToProgram")}</ActionLink>}{onDismiss&&<Button onClick={onDismiss}>{L("csa.dismissStatus")}</Button>}</div>}</Section></div>;
}
