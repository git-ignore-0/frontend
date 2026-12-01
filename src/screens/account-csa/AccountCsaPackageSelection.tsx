"use client";

import {useCallback,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore,type ReactNode,type RefObject} from "react";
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
import {capturePageSession,GUEST_SESSION_BINDING,isPageSessionCurrent,onPageSessionRetired} from "@/auth/public-session-context";
import {AuthEntry} from "@/components/auth/AuthEntry";
import {CHECKOUT_CONTINUATION_KEY,checkoutAddressHref,checkoutContinuationForRoute,checkoutDestination,checkoutHasResume,checkoutRequiresMember,checkoutResumeHref,clearCheckoutResume,clearCheckoutContinuation,saveCheckoutContinuation,updateCheckoutContinuation,type CheckoutContinuation,type CsaContinuationDraft} from "@/account/checkout-continuation";
import {CHECKOUT_CONTINUATION_COPY} from "@/data/checkout-continuation-copy";
import type {CsaPurchaseConfirmation,CsaPurchaseStatus,CsaQuote,CsaVoucherPreview} from "@/account/csa-service";
import {AccountApiError,confirmCsaTransfer,createCsaPaymentQuote,csaConfirmationRejection} from "@/account/csa-service";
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
import {CSA_PENDING_STORAGE_KEY,canonicalCsaRequestCode,csaPendingStorageKey,readCsaPendingSnapshot,resolveCsaSubmittedReference,resolveCsaPaymentAttempt,discardCsaPending,saveCsaPending,saveCsaSubmitted,cancelCsaPrepared,withCsaAttemptLock,csaPreparedSnapshot,csaSubmissionSnapshot,restoreCsaUndispatched} from "./csa-pending-storage";
import {useCsaPendingPurchase,readCsaRecovery,isCsaOpen,type CsaSubmittedAttempt} from "./useCsaPendingPurchase";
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

export function AccountCsaPendingSyncError({locale,onRetry,storageError=false}:{locale:Locale;onRetry:()=>void;storageError?:boolean}){
  const L=(key:string)=>copyText(locale,key);
  return <Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-account-package-selection">
    <DataState kind="error" title={L("state.failedTitle")} description={L(storageError?"csa.paymentStorageUnavailable":"state.failedDesc")}/>
    <div className="csa-purchase-actions">
      <Button variant="outline" onClick={onRetry}>{L("common.retry")}</Button>
      {storageError&&<ActionLink variant="outline" href="#site-contact">{L("csa.contactSupport")}</ActionLink>}
    </div>
  </Section>;
}

type PurchaseSelectionProps={initialPackageId?:string;initialPackagePage?:number;initialSelection?:CsaSelection|null;initialSelectionInvalid?:boolean;initialSelectionResume?:boolean;trackerHref?:string;csaHref?:string};
export function AccountCsaPackageSelection(props:PurchaseSelectionProps={}){
 const auth=useAuth(),{accountSessionKey,ui}=useNFV();
 const pageSession=auth.status==="guest"?capturePageSession():null;
 const currentHref=typeof window!=="undefined"?window.location.pathname+window.location.search:csaPurchaseHref(ui.locale,props.initialPackageId,props.initialPackagePage);
 if(checkoutRequiresMember(auth.status,currentHref,!!pageSession&&pageSession.binding!==GUEST_SESSION_BINDING)){
  const resume=checkoutHasResume(currentHref)?checkoutDestination(currentHref):null;
  return <AuthEntry embedded locale={ui.locale} expired returnTo={resume??csaPurchaseHref(ui.locale)} notice={resume?undefined:CHECKOUT_CONTINUATION_COPY[ui.locale].restartAfterSignIn}/>;
 }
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
  const address=data.shippingAddress??undefined;
  const addressState=ui.accountFetchState.address;
  const actionBoundary=useRef<{auth:typeof auth;owner:string;resumeProblem:boolean;address:typeof address;addressState:typeof addressState;selection:string;catalogReady:boolean;step:PurchaseStep;termsKey:string;accepted:boolean;voucherReady:boolean;appliedVoucher:CsaVoucherPreview|undefined}|null>(null);
  const [resumeVersion,setResumeVersion]=useState(0),[resumeProblem,setResumeProblem]=useState(false);
  const continuation=useRef<CheckoutContinuation|null>(null),continuationRead=useRef("");
  const [continuationReady,setContinuationReady]=useState("");
  const [continuationError,setContinuationError]=useState(""),[invalidSelection,setInvalidSelection]=useState(initialSelectionInvalid);
  const {status,page,retry}=useCsaPackages(ui.locale,initialPackagePage);
  useEffect(()=>{
    const returned=(event:PageTransitionEvent)=>{if(event.persisted){continuationRead.current="";setContinuationReady("");setResumeVersion(value=>value+1);retry();}};
    window.addEventListener("pageshow",returned);return()=>window.removeEventListener("pageshow",returned);
  },[retry]);
  const packages=page?.data;
  const navigationEpoch=useRef(0);
  const [navigation,setNavigation]=useState(()=>{
    const href=typeof window!=="undefined"?window.location.pathname+window.location.search:initialSelectionResume&&initialSelection?csaPurchaseAuthHref(ui.locale,initialSelection,initialPackagePage):currentHref;
    return {href,context:parseCsaPurchaseQuery(new URL(href,"https://checkout.invalid").searchParams),epoch:0};
  });
  const replaceNavigation=useCallback((href:string,write=true)=>{
    if(write)window.history.replaceState(window.history.state,"",href);
    const epoch=++navigationEpoch.current;
    setNavigation({href,context:parseCsaPurchaseQuery(new URL(href,"https://checkout.invalid").searchParams),epoch});
  },[]);
  const clearResume=useCallback(()=>clearCheckoutResume({location:window.location,history:{state:window.history.state,replaceState:(_state,_unused,href)=>replaceNavigation(href)}}),[replaceNavigation]);
  const canPurchase=(correction=false,reconciliation=false)=>{
    const boundary=actionBoundary.current;if(!boundary||boundary.resumeProblem&&!reconciliation)return false;
    const current=boundary.auth,href=window.location.pathname+window.location.search;
    const binding=current.status==="guest"?capturePageSession():null;
    if(checkoutRequiresMember(current.status,href,!!binding&&binding.binding!==GUEST_SESSION_BINDING))return false;
    const allowed=!guestMode&&current.status==="authenticated"&&current.session?.subject===subject&&boundary.owner===subject;
    if(!allowed)return false;
    if(reconciliation)return true; // Exact financial cleanup does not restore or extend an editable draft.
    if(checkoutHasResume(href))try{
      const saved=checkoutContinuationForRoute(window.sessionStorage,subject,href);
      if(!saved||(!continuation.current&&!correction)||continuation.current&&saved.id!==continuation.current.id){
        rejectResume();return false;
      }
    }catch{setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);return false;}
    return true;
  };
  const [selected,setSelected]=useState<CsaSelection|null>(()=>checkoutHasResume(navigation.href)?null:initialSelection??null);
  // Explicit selections never silently fall back to a different option or plan.
  const preferredPackage=navigation.context.packageId??(navigation.epoch===0?initialPackageId:null);
  const candidate=selected??(!invalidSelection&&!resumeProblem&&!checkoutHasResume(navigation.href)?createCsaSelection(packages??[],preferredPackage):null);
  const current=csaSelectionSummary(packages??[],candidate)?candidate:null;
  const selectionIdentity=current?JSON.stringify(current):"";
  const selectionUnavailable=status==="ready"&&!current&&!!(selected||preferredPackage);
  const [dialog,setDialog]=useState<"auth"|{epoch:number;binding:string|undefined}|null>(null),triggerRef=useRef<HTMLElement|null>(null),addressEditRef=useRef<HTMLButtonElement|null>(null);
  const exactHref=current?csaPurchaseHref(ui.locale,current.packageId,initialPackagePage,current):csaPurchaseHref(ui.locale,initialPackageId,initialPackagePage);
  const authReturnHref=current?csaPurchaseAuthHref(ui.locale,current,initialPackagePage):exactHref;
  const actionBinding=auth.session?.binding;
  const [submission,setSubmitted]=useState<{binding:typeof actionBinding;attempt:CsaSubmittedAttempt}|null>(null);
  const [confirmed,setConfirmed]=useState<{binding:typeof actionBinding;value:CsaPurchaseStatus}|null>(null);
  const [dismissal,setDismissal]=useState<{binding:typeof actionBinding;codes:ReadonlySet<string>}|null>(null);
  const submitted=auth.status==="checking"||submission?.binding===actionBinding?submission?.attempt??null:null;
  const confirmation=auth.status==="checking"||confirmed?.binding===actionBinding?confirmed?.value??null:null;
  const retired=dismissal?.binding===actionBinding?dismissal?.codes:undefined;
  const setConfirmation=(value:CsaPurchaseStatus)=>setConfirmed({binding:actionBinding,value});
  const retireTerminal=(requestCode:string)=>{
    const code=canonicalCsaRequestCode(requestCode);
    if(!code)return;
    setDismissal(previous=>{
      const codes=new Set(previous?.binding===actionBinding?previous?.codes:undefined);
      codes.add(code);
      return {binding:actionBinding,codes};
    });
  };
  const [submittedQuote,setSubmittedQuote]=useState<CsaQuote|null>(null);
  const documentActive=useRef(true);
  const pageActive=useCallback(()=>{
    const authSession=actionBoundary.current?.auth.session;
    const pageSession=capturePageSession();
    return documentActive.current&&(!authSession?.binding||!!pageSession&&pageSession.binding===authSession.binding&&isPageSessionCurrent(pageSession));
  },[]);
  const continuationOwnerCurrent=useCallback(()=>{
    const boundary=actionBoundary.current;
    return !!subject&&boundary?.auth.status==="authenticated"&&boundary.auth.session?.subject===subject&&boundary.owner===subject&&pageActive();
  },[subject,pageActive]);
  const pending=useCsaPendingPurchase(subject,submitted,pageActive,confirmation,retired);
  const subscribeReference=useCallback((changed:()=>void)=>{
    const stored=(event:StorageEvent)=>{if(event.key===null||event.key===CSA_PENDING_STORAGE_KEY||event.key===csaPendingStorageKey(subject))changed();};
    const restored=(event:PageTransitionEvent)=>{if(event.persisted)changed();};
    window.addEventListener("storage",stored);window.addEventListener("pageshow",restored);
    return()=>{window.removeEventListener("storage",stored);window.removeEventListener("pageshow",restored);};
  },[subject]);
  const storageSnapshot=useSyncExternalStore(subscribeReference,()=>{if(typeof window==="undefined")return null;try{return readCsaPendingSnapshot(window.localStorage,subject);}catch{return "storage_unavailable";}},()=>null);

  const financialAttempt=useRef<CsaSubmittedAttempt|null>(null);
  const transitionAttempt=useCallback((next:CsaSubmittedAttempt|null)=>{
    financialAttempt.current=next;setSubmitted(next?{binding:actionBinding,attempt:next}:null);
  },[actionBinding]);
  const pendingBoundary=useRef<typeof pending|null>(null);
  useLayoutEffect(()=>{pendingBoundary.current=pending;return()=>{pendingBoundary.current=null;};},[pending]);
  const voucher=useCsaVoucher(current,ui.locale);
  const [step,setStep]=useState<PurchaseStep>("choose");
  const [quote,setQuote]=useState<CsaQuote|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [editableGeneration,setEditableGeneration]=useState(0);
  const [repairableReservation,setRepairableReservation]=useState<{requestCode:string;binding:string|undefined;expectedSnapshot:string}|null>(null);
  const [termsAcceptance,setTermsAcceptance]=useState<{documentKey:string;keys:string[];submitted:boolean}>({documentKey:"",keys:[],submitted:false});
  const [uncertain,setUncertain]=useState(false);
  const quoteIntent=useRef<{generation:number;epoch:number;href:string;binding:string|undefined;selection:string}|null>(null);
  const preparationRef=useRef<object|null>(null);
  const reservationRef=useRef<{subject:string;requestCode:string;operationId:string;previousSnapshot:string;expectedSnapshot:string;binding:string|undefined;quote:CsaQuote;invoked:boolean}|null>(null);
  const cancellationRef=useRef(false);
  const terms=useCsaTerms(ui.locale,step==="terms"&&(!feedback||rechecking));
  const termsDocumentKey=terms.document?csaTermsAcceptanceKey(terms.document):"";
  const acceptedTerms=termsAcceptance.documentKey===termsDocumentKey?termsAcceptance.keys:[];
  const termsSubmitted=termsAcceptance.documentKey===termsDocumentKey&&termsAcceptance.submitted;
  const termsAccepted=!!terms.document&&terms.document.content.sections.every(section=>acceptedTerms.includes(section.key));
  const voucherReady=voucher.ready&&!voucher.loading;
  const appliedVoucher=voucher.applied;
  useLayoutEffect(()=>{
    actionBoundary.current={auth,owner:accountSessionKey,resumeProblem,address,addressState,
      selection:selectionIdentity,catalogReady:status==="ready",step,termsKey:termsDocumentKey,
      accepted:termsAccepted,voucherReady,appliedVoucher};
    return()=>{actionBoundary.current=null;};
  },[auth,accountSessionKey,resumeProblem,address,addressState,selectionIdentity,status,step,
    termsDocumentKey,termsAccepted,voucherReady,appliedVoucher]);
  const activeQuote=useRef<CsaQuote|null>(null);
  useLayoutEffect(()=>{activeQuote.current=step==="payment"?quote:null;return()=>{activeQuote.current=null;};},[step,quote]);
  const confirmingRef=useRef(false),quoteSubmitting=useRef(false),generation=useRef(0),mounted=useRef(false);
  // Official confirmations retain the existing owner lifetime across a transient session check.
  useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false;}},[]);
  const actionCurrent=()=>{
    const boundary=actionBoundary.current;
    return !!boundary&&mounted.current&&editableGeneration===generation.current&&navigation.epoch===navigationEpoch.current&&
      navigation.href===window.location.pathname+window.location.search&&selectionIdentity===boundary.selection&&
      boundary.owner===subject&&boundary.auth.status==="authenticated"&&boundary.auth.session?.subject===subject&&
      boundary.auth.session.binding===actionBinding&&pageActive();
  };
  const recoveryUsable=(latest:typeof pending|null):latest is typeof pending=>
    !!latest?.reconciled&&latest.storageAvailable===true&&!latest.error&&!latest.cleanupError&&latest.isCurrent?.()!==false;
  const verifiedSession=useRef(auth.session);
  const retryPending=pending.retry,changeVoucher=voucher.change;
  useEffect(()=>{
    if(auth.status!=="authenticated"||verifiedSession.current?.subject===auth.session?.subject&&verifiedSession.current?.binding===auth.session?.binding)return;
    const nextGeneration=++generation.current;preparationRef.current=null;quoteSubmitting.current=false;activeQuote.current=null;
    let active=true;
    queueMicrotask(()=>{if(!active)return;
      verifiedSession.current=auth.session;setEditableGeneration(nextGeneration);setBusy(confirmingRef.current);setQuote(null);setSubmittedQuote(null);
      transitionAttempt(null);setConfirmed(null);setDismissal(null);
      setTermsAcceptance({documentKey:"",keys:[],submitted:false});
      setStep(value=>value==="payment"||value==="terms"?"account":value);
    });return()=>{active=false;};
  },[auth.status,auth.session,transitionAttempt]);
  const L=(key:string)=>copyText(ui.locale,key);
  const officialRequest=pending.open??pending.current??pending.lastKnown??pending.value??confirmation;
  const visibleRequest=officialRequest&&!isCsaOpen(officialRequest)&&retired?.has(canonicalCsaRequestCode(officialRequest.requestCode)??"")?null:officialRequest;
  const hasPersistedRequest=!!subject&&!pending.ready;
  const clearRejectedResume=useCallback(()=>{
    continuation.current=null;setContinuationReady("");setSelected(null);setInvalidSelection(false);changeVoucher("");
    setQuote(null);setTermsAcceptance({documentKey:"",keys:[],submitted:false});setStep("choose");
    replaceNavigation(csaPurchaseHref(ui.locale));
  },[changeVoucher,replaceNavigation,ui.locale,setSelected,setQuote,setTermsAcceptance,setStep]);
  const rejectResume=useCallback(()=>{
    clearRejectedResume();setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);
  },[clearRejectedResume,ui.locale]);
  const verifiedEditable=useRef<{
    page:NonNullable<ReturnType<typeof capturePageSession>>;
    href:string;
    epoch:number;
    draft:CsaContinuationDraft;
  }|null>(null);
  useLayoutEffect(()=>{
    // A transient session check may retire the page before it verifies the next session.
    if(auth.status!=="authenticated")return;
    const page=capturePageSession(),session=auth.session;
    verifiedEditable.current=subject&&session?.subject===subject&&accountSessionKey===subject&&
      page&&page.binding===session.binding&&isPageSessionCurrent(page)&&status==="ready"&&current&&
      !invalidSelection&&!resumeProblem&&!visibleRequest&&!checkoutHasResume(currentHref)
      ?{page,href:currentHref,epoch:navigation.epoch,draft:{kind:"csa",selection:current,voucher:voucher.code,stage:"account"}}
      :null;
  },[auth.status,auth.session,subject,accountSessionKey,status,current,invalidSelection,resumeProblem,visibleRequest,currentHref,navigation.epoch,voucher.code]);
  useLayoutEffect(()=>onPageSessionRetired(()=>{
    const restart=csaPurchaseHref(ui.locale);
    if(window.location.pathname!==restart)return;
    const href=window.location.pathname+window.location.search;
    if(checkoutHasResume(href)&&checkoutDestination(href))return;
    const editable=verifiedEditable.current;
    let destination=restart;
    if(editable&&editable.href===href&&editable.epoch===navigationEpoch.current&&editable.page===capturePageSession()){
      try{
        const storage=window.sessionStorage,draft=editable.draft;
        // Automatic retirement must not replace another route's or owner's existing continuation.
        if(storage.getItem(CHECKOUT_CONTINUATION_KEY)===null){
          const returnTo=csaPurchaseHref(ui.locale,draft.selection.packageId,initialPackagePage,draft.selection);
          const saved=saveCheckoutContinuation(storage,{owner:subject,returnTo,draft},crypto.randomUUID());
          if(storage.getItem(CHECKOUT_CONTINUATION_KEY)===JSON.stringify(saved))destination=checkoutResumeHref(saved);
        }
      }catch{/* A clean return requires a new explicit selection. */}
    }
    // Session replacement can reload immediately after notifying retirement listeners.
    if(href!==destination)try{window.history.replaceState(window.history.state,"",destination);}
    catch{window.location.replace(destination);}
  }),[subject,initialPackagePage,ui.locale]);
  const captureTrigger=()=>{triggerRef.current=document.activeElement instanceof HTMLElement?document.activeElement:null;};
  const addressRequired=addressState==="ready"&&!csaAccountReview(address).complete&&
    !!data.profile.name.trim()&&!!data.profile.phone.trim()&&
    (!address||!!address.name.trim()&&!!address.phone.trim());
  const addressCorrectionAvailable=!!current&&!feedback&&!resumeProblem&&auth.status==="authenticated"&&accountSessionKey===subject&&
    addressRequired&&pending.ready&&!pending.error&&!pending.cleanupError&&!submitted&&!visibleRequest&&!busy;
  const addressDialog=dialog&&dialog!=="auth"?dialog:null;
  const activeAddressDialog=addressDialog&&addressCorrectionAvailable&&step==="account"&&
    addressDialog.epoch===navigation.epoch&&addressDialog.binding===actionBinding?addressDialog:null;
  const addressBoundary=useRef<{available:boolean;dialog:typeof activeAddressDialog}|null>(null);
  useLayoutEffect(()=>{
    addressBoundary.current={available:addressCorrectionAvailable,dialog:activeAddressDialog};
    return()=>{addressBoundary.current=null;};
  },[addressCorrectionAvailable,activeAddressDialog]);
  useEffect(()=>{
    if(!addressDialog||activeAddressDialog)return;
    queueMicrotask(()=>setDialog(value=>value===addressDialog?null:value));
  },[addressDialog,activeAddressDialog]);
  const openAddressDialog=()=>{
    if(actionCurrent()&&addressBoundary.current?.available)
      setDialog({epoch:navigation.epoch,binding:actionBinding});
  };
  useEffect(()=>{
    const changed=()=>{
      const unresolved=confirmingRef.current;
      setEditableGeneration(++generation.current);preparationRef.current=null;quoteSubmitting.current=false;activeQuote.current=null;setBusy(unresolved);
      if(unresolved){setUncertain(true);retryPending();}
      const href=window.location.pathname+window.location.search,parsed=parseCsaPurchaseQuery(window.location.search);
      replaceNavigation(href,false);
      continuation.current=null;continuationRead.current="";setContinuationReady("");setResumeProblem(false);setContinuationError("");
      if(!parsed.invalid&&parsed.page!==initialPackagePage){window.location.reload();return;}
      setSelected(checkoutHasResume(href)?null:parsed.selection);setInvalidSelection(parsed.invalid);setQuote(null);
      setTermsAcceptance({documentKey:"",keys:[],submitted:false});setStep("choose");setDialog(null);
    };
    const restored=(event:PageTransitionEvent)=>{
      if(!event.persisted)return;
      documentActive.current=true;
      const href=window.location.pathname+window.location.search;
      if(href!==currentHref){changed();return;}
      replaceNavigation(href,false);
    };
    const hidden=()=>{documentActive.current=false;setDialog(null);};
    window.addEventListener("popstate",changed);window.addEventListener("pageshow",restored);window.addEventListener("pagehide",hidden);
    return()=>{window.removeEventListener("popstate",changed);window.removeEventListener("pageshow",restored);window.removeEventListener("pagehide",hidden);};
  },[initialPackagePage,currentHref,replaceNavigation,retryPending]);
  useEffect(()=>{
    const href=window.location.pathname+window.location.search;
    if(href!==navigation.href||navigation.context.proceed||!current||feedback||invalidSelection||checkoutHasResume(href)||href===exactHref)return;
    const epoch=navigationEpoch.current;let active=true;
    queueMicrotask(()=>{if(active&&epoch===navigationEpoch.current&&window.location.pathname+window.location.search===href)replaceNavigation(exactHref);});
    return()=>{active=false;};
  },[exactHref,current,feedback,invalidSelection,navigation,replaceNavigation]);
  useEffect(()=>{
    if(!navigation.context.proceed||guestMode||feedback||pending.error)return;
    const official=!!visibleRequest&&pending.reconciled;
    const invalid=status==="ready"&&(!current||invalidSelection);
    const review=pending.ready&&status==="ready"&&addressState==="ready"&&!!current;
    if(!official&&!invalid&&!review)return;
    let active=true;
    queueMicrotask(()=>{
      if(!active||!continuationOwnerCurrent()||navigationEpoch.current!==navigation.epoch||window.location.pathname+window.location.search!==navigation.href)return;
      const url=new URL(navigation.href,"https://checkout.invalid");
      if(!parseCsaPurchaseQuery(url.searchParams).proceed)return;
      url.searchParams.delete("continue");const href=url.pathname+url.search;
      replaceNavigation(href);
      if(official)return;
      if(invalid){setInvalidSelection(true);setStep("choose");return;}
      setStep("account");
      if(addressCorrectionAvailable)setDialog({epoch:navigationEpoch.current,binding:actionBinding});
    });return()=>{active=false;};
  },[navigation,guestMode,feedback,pending.ready,pending.reconciled,pending.error,visibleRequest,status,addressState,current,invalidSelection,addressCorrectionAvailable,actionBinding,replaceNavigation,continuationOwnerCurrent]);
  useEffect(()=>{
    if(guestMode||feedback||auth.status!=="authenticated"||accountSessionKey!==subject||!visibleRequest)return;
    const epoch=navigationEpoch.current;let active=true;
    queueMicrotask(()=>{
      if(!active||!continuationOwnerCurrent()||epoch!==navigationEpoch.current||window.location.pathname+window.location.search!==currentHref)return;
      if(!checkoutHasResume(currentHref))return;
      try{
        const saved=checkoutContinuationForRoute(window.sessionStorage,subject,currentHref);
        if(saved){
          clearCheckoutContinuation(window.sessionStorage,saved);clearResume();
        }else{clearRejectedResume();}
      }catch{clearRejectedResume();}
      continuation.current=null;setContinuationReady("");
    });
    return()=>{active=false;};
  },[guestMode,feedback,auth.status,accountSessionKey,subject,visibleRequest,currentHref,clearResume,clearRejectedResume,continuationOwnerCurrent]);
  useEffect(()=>{
    if(guestMode||feedback||auth.status!=="authenticated"||accountSessionKey!==subject||status!=="ready"||!packages||hasPersistedRequest||pending.error||visibleRequest)return;
    const href=currentHref,epoch=navigationEpoch.current;
    if(!checkoutHasResume(href))return;
    const identity=JSON.stringify([subject,href,resumeVersion]);if(continuationRead.current===identity)return;
    let active=true;
    queueMicrotask(()=>{if(!active||!continuationOwnerCurrent()||epoch!==navigationEpoch.current||window.location.pathname+window.location.search!==href)return;
    continuationRead.current=identity;
    try{
      const saved=checkoutContinuationForRoute(window.sessionStorage,subject,`${window.location.pathname}${window.location.search}`);
      if(!saved||saved.draft.kind!=="csa"){rejectResume();return;}
      if(!csaSelectionSummary(packages,saved.draft.selection)){
        clearCheckoutContinuation(window.sessionStorage,saved);clearResume();setInvalidSelection(true);setStep("choose");return;
      }
      continuation.current=saved;setContinuationReady(saved.id);setSelected(saved.draft.selection);
      changeVoucher(saved.draft.voucher);setQuote(null);setTermsAcceptance({documentKey:"",keys:[],submitted:false});setStep("account");
    }catch{setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
    });return()=>{active=false};
    // The exact route identity prevents repeated draft adoption.
  },[guestMode,feedback,auth.status,accountSessionKey,subject,status,packages,hasPersistedRequest,pending.error,visibleRequest,ui.locale,resumeVersion,currentHref,clearResume,changeVoucher,rejectResume,continuationOwnerCurrent]);
  const editableDraft=current?JSON.stringify({kind:"csa",selection:current,voucher:voucher.code,stage:"account"} satisfies CsaContinuationDraft):"";
  useEffect(()=>{
    const saved=continuation.current;
    if(!saved||!selected||feedback||status!=="ready"||!packages||hasPersistedRequest||pending.error||visibleRequest||csaSelectionSummary(packages,selected))return;
    const href=currentHref,epoch=navigationEpoch.current;let active=true;
    queueMicrotask(()=>{if(!active||!continuationOwnerCurrent()||epoch!==navigationEpoch.current||window.location.pathname+window.location.search!==href)return;
      try{clearCheckoutContinuation(window.sessionStorage,saved);}catch{/* Invalid selections remain blocked even without storage. */}
      clearResume();continuation.current=null;setContinuationReady("");setSelected(null);setQuote(null);setStep("choose");setInvalidSelection(true);
    });return()=>{active=false};
  },[selected,feedback,status,packages,hasPersistedRequest,pending.error,visibleRequest,currentHref,clearResume,continuationOwnerCurrent]);
  useEffect(()=>{
    const saved=continuation.current;
    if(!saved||saved.id!==continuationReady||feedback||auth.status!=="authenticated"||accountSessionKey!==subject||hasPersistedRequest||pending.error||visibleRequest||!editableDraft)return;
    const route=currentHref,epoch=navigationEpoch.current;let active=true;
    queueMicrotask(()=>{if(!active||!continuationOwnerCurrent()||epoch!==navigationEpoch.current||window.location.pathname+window.location.search!==route)return;
    try{
      const draft=JSON.parse(editableDraft) as CsaContinuationDraft,returnTo=csaPurchaseHref(ui.locale,draft.selection.packageId,initialPackagePage,draft.selection);
      if(updateCheckoutContinuation(window.sessionStorage,saved,draft,returnTo)){
        const href=checkoutResumeHref({...saved,returnTo});
        continuationRead.current=JSON.stringify([subject,href,resumeVersion]);
        replaceNavigation(href);
      }
      else{rejectResume();}
    }catch{setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
    });return()=>{active=false};
  },[continuationReady,feedback,auth.status,accountSessionKey,subject,hasPersistedRequest,pending.error,visibleRequest,editableDraft,ui.locale,initialPackagePage,resumeVersion,currentHref,rejectResume,replaceNavigation,continuationOwnerCurrent]);
  const openAccount=(core=false,prerequisite?:NonNullable<typeof addressDialog>)=>{
    const latest=pendingBoundary.current,attempt=financialAttempt.current;
    if(!actionCurrent()||!recoveryUsable(latest)||!current||quoteSubmitting.current||confirmingRef.current||
      cancellationRef.current||preparationRef.current||latest.open||latest.unresolved||latest.readId?.inFlight||
      prerequisite&&addressBoundary.current?.dialog!==prerequisite)return;
    const correction=attempt?.phase==="rejected"||attempt?.phase==="prepared"||attempt?.phase==="exposed"||
      latest.preparations.length>0||latest.rejected?.phase==="rejected";
    if(attempt&&!correction||!canPurchase(correction)||!latest.ready&&!correction||isCsaOpen(visibleRequest)||
      visibleRequest&&!correction||actionBoundary.current?.addressState!=="ready")return;
    try{
      if(readCsaPendingSnapshot(window.localStorage,subject)!==latest.snapshot){pending.retry();return;}
      const saved=saveCheckoutContinuation(window.sessionStorage,{owner:subject,returnTo:csaPurchaseHref(ui.locale,current.packageId,initialPackagePage,current),draft:{kind:"csa",selection:current,voucher:voucher.code,stage:"account"}},crypto.randomUUID());
      continuation.current=saved;setContinuationReady(saved.id);
      continuationRead.current=JSON.stringify([subject,checkoutResumeHref(saved),resumeVersion]);
      replaceNavigation(checkoutResumeHref(saved));
      window.location.assign(core?siteAccountHref(ui.locale,checkoutResumeHref(saved)):checkoutAddressHref(saved));
    }catch{setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
  };
  const resetEditable=useCallback((next:PurchaseStep)=>{
    setEditableGeneration(++generation.current);preparationRef.current=null;quoteSubmitting.current=false;activeQuote.current=null;quoteIntent.current=null;reservationRef.current=null;setRepairableReservation(null);
    transitionAttempt(null);setConfirmed(null);setSubmittedQuote(null);setQuote(null);
    setTermsAcceptance({documentKey:"",keys:[],submitted:false});setStep(next);setUncertain(false);setError("");
    setContinuationError("");setResumeProblem(false);
    try{const saved=continuation.current??checkoutContinuationForRoute(window.sessionStorage,subject,window.location.pathname+window.location.search);if(saved)clearCheckoutContinuation(window.sessionStorage,saved);}catch{/* Retiring the URL nonce below prevents adoption of an unsaved editable cleanup. */}
    continuation.current=null;setContinuationReady("");
    if(checkoutHasResume(window.location.pathname+window.location.search))clearResume();
  },[clearResume,transitionAttempt,subject,setEditableGeneration,setRepairableReservation,setConfirmed,
    setSubmittedQuote,setQuote,setTermsAcceptance,setStep,setUncertain,setError]);
  const dismissRequest=async(requestCode:string)=>{
    const latest=pendingBoundary.current,code=canonicalCsaRequestCode(requestCode);
    if(!code||confirmingRef.current||cancellationRef.current||preparationRef.current||!actionCurrent()||!canPurchase(true,true)||
      !recoveryUsable(latest)||latest.snapshot!==pending.snapshot||latest.open||latest.unresolved||
      latest.preparations.length||latest.rejections.length||canonicalCsaRequestCode(visibleRequest?.requestCode)!==code||isCsaOpen(visibleRequest))return;
    cancellationRef.current=true;setBusy(true);setError("");
    try{
      await withCsaAttemptLock(window,subject,async()=>{
        if(!actionCurrent()||!recoveryUsable(pendingBoundary.current)||
          readCsaPendingSnapshot(window.localStorage,subject)!==latest.snapshot)throw Error("payment_reference_conflict");
        const fresh=await readCsaRecovery(window,subject,ui.locale,financialAttempt.current,null,code,actionCurrent,{retired});
        if(!actionCurrent()||!canPurchase(true,true)||confirmingRef.current||fresh.snapshot!==latest.snapshot)throw Error("payment_reference_conflict");
        if(fresh.open)setConfirmation(fresh.open);
        const exact=fresh.outcomes.get(code);
        if(fresh.error||!fresh.storageAvailable||fresh.open||!exact||isCsaOpen(exact)||fresh.unresolvedCodes.length||fresh.preparations.length||fresh.rejections.length)throw Error("payment_reference_conflict");
        let raw=readCsaPendingSnapshot(window.localStorage,subject);
        if(raw!==fresh.snapshot)throw Error("payment_reference_conflict");
        const saved=resolveCsaPaymentAttempt(raw,{subject});
        if(saved&&saved.phase!=="cancelled"){
          if(saved.requestCode!==code)throw Error("payment_reference_conflict");
          if(!saveCsaPending(window.localStorage,subject,exact,raw,code))throw Error("payment_storage_unavailable");
          raw=readCsaPendingSnapshot(window.localStorage,subject);
        }
        if(!discardCsaPending(window.localStorage,{subject},code,raw))throw Error("payment_storage_unavailable");
        retireTerminal(code);resetEditable("choose");pending.retry();
      });
    }catch{if(mounted.current){setError("payment_cleanup_failed");pending.retry();}}
    finally{cancellationRef.current=false;if(mounted.current)setBusy(false);}
  };
  const cancelPreparation=async(requestCode:string,noTransfer=false)=>{
    if(confirmingRef.current||cancellationRef.current||preparationRef.current||!actionCurrent()||!canPurchase(true,true))return;
    const latest=pendingBoundary.current,sameAttempt=financialAttempt.current===submitted;
    // This only retires the exact local quote before persistence; it does not clear durable evidence.
    if(sameAttempt&&submitted?.requestCode===requestCode&&["preparing","storage_blocked"].includes(submitted.phase)&&!busy){
      resetEditable("account");pending.retry();return;
    }
    if(!recoveryUsable(latest)||latest.snapshot!==pending.snapshot||latest.unresolved||latest.rejections.length||
      !latest.preparations.some(item=>item.requestCode===requestCode&&!item.legacy)&&!sameAttempt)return;
    cancellationRef.current=true;setBusy(true);setError("");
    try{
      await withCsaAttemptLock(window,subject,async()=>{
        if(!actionCurrent()||!recoveryUsable(pendingBoundary.current)||
          readCsaPendingSnapshot(window.localStorage,subject)!==latest.snapshot)throw Error("payment_reference_conflict");
        const fresh=await readCsaRecovery(window,subject,ui.locale,financialAttempt.current,null,requestCode,actionCurrent,{retired});
        if(!actionCurrent()||!canPurchase(true,true)||confirmingRef.current||fresh.snapshot!==latest.snapshot||fresh.error||!fresh.storageAvailable||fresh.inFlight||fresh.unresolvedCodes.length||fresh.rejections.length||fresh.outcomes.get(requestCode))throw Error("payment_reference_conflict");
        const raw=readCsaPendingSnapshot(window.localStorage,subject);if(raw!==fresh.snapshot)throw Error("payment_reference_conflict");
        const saved=resolveCsaPaymentAttempt(raw,{subject});
        if(saved&&saved.phase!=="cancelled"){
          if(!cancelCsaPrepared(window.localStorage,subject,requestCode,raw,noTransfer))throw Error("payment_reference_conflict");
        }else if(financialAttempt.current?.requestCode!==requestCode||!["preparing","prepared","storage_blocked"].includes(financialAttempt.current.phase))throw Error("payment_reference_conflict");
        if(fresh.value&&!isCsaOpen(fresh.value))retireTerminal(fresh.value.requestCode);
        resetEditable("account");pending.retry();
      });
    }catch{if(mounted.current){setError("payment_cleanup_failed");pending.retry();}}
    finally{cancellationRef.current=false;if(mounted.current)setBusy(false);}
  };
  const overlays=dialog==="auth"&&guestMode?<SignInRequiredDialog locale={ui.locale} returnTo={authReturnHref} returnRef={triggerRef} onClose={()=>setDialog(null)}/>
    :activeAddressDialog?<ShippingAddressRequiredDialog locale={ui.locale} returnRef={addressEditRef}
      onClose={()=>setDialog(value=>value===activeAddressDialog?null:value)}
      onEditAddress={()=>openAccount(false,activeAddressDialog)}/>:null;
  const proceed=()=>{
    if(!current||invalidSelection||!voucher.ready||voucher.loading||feedback)return;
    if(guestMode){captureTrigger();setDialog("auth");return;}
    const latest=pendingBoundary.current;
    if(!actionCurrent()||financialAttempt.current||!canPurchase()||!recoveryUsable(latest)||!latest.ready||latest.open)return;
    setStep("account");openAddressDialog();
  };

  const quoteMatchesAddress=(paymentQuote:CsaQuote,latest:{address:typeof address;addressState:typeof addressState}|null)=>{
    return latest?.addressState==="ready"&&csaAccountReview(latest.address).complete&&
      !!latest.address?.shippingAddressVersion&&latest.address.shippingAddressVersion===paymentQuote.shippingAddressVersion&&
      !!latest.address.updatedAt&&latest.address.updatedAt===paymentQuote.shippingAddressUpdatedAt;
  };
  const preparePayment=async(paymentQuote:CsaQuote,quoteGeneration:number,quoteEpoch:number)=>{
    if(preparationRef.current||confirmingRef.current||cancellationRef.current)return false;
    const intent=quoteIntent.current;
    const contextCurrent=()=> {
      const boundary=actionBoundary.current;
      return !!intent&&mounted.current&&quoteIntent.current===intent&&intent.generation===quoteGeneration&&
        quoteGeneration===generation.current&&intent.epoch===quoteEpoch&&quoteEpoch===navigationEpoch.current&&
        intent.href===window.location.pathname+window.location.search&&boundary?.auth.status==="authenticated"&&
        boundary.owner===subject&&boundary.auth.session?.subject===subject&&intent.binding===boundary.auth.session.binding&&
        intent.selection===boundary.selection&&pageActive();
    };
    if(!contextCurrent()){if(mounted.current)pending.retry();return false;}
    const valid=()=>!!actionBoundary.current?.catalogReady&&canPurchase()&&quoteMatchesAddress(paymentQuote,actionBoundary.current)&&!csaQuoteExpired(paymentQuote.expiresAt);
    if(!valid()){
      setQuote(null);setStep("account");
      setError(csaQuoteExpired(paymentQuote.expiresAt)?"csa_payment_quote_expired":"csa_purchase_auth_account_incomplete");
      return false;
    }
    const previous=financialAttempt.current;
    const operation={requestCode:paymentQuote.requestCode,phase:"preparing"} as const;
    preparationRef.current=operation;
    const owns=()=>mounted.current&&preparationRef.current===operation;
    transitionAttempt(operation);setBusy(true);
    try{
      return await withCsaAttemptLock(window,subject,async()=>{
        if(!owns()||!contextCurrent())return false;
        const fresh=await readCsaRecovery(window,subject,ui.locale,null,null,paymentQuote.requestCode,()=>owns()&&contextCurrent(),{retired});
        if(!owns()||!contextCurrent())return false;
        const known=fresh.open??fresh.outcomes.get(paymentQuote.requestCode);
        if(known)setConfirmation(known);
        if(!valid()){transitionAttempt(null);setQuote(null);setStep("account");return false;}
        if(!fresh.storageAvailable)throw Error("payment_storage_unavailable");
        if(fresh.error||fresh.cleanupError)throw Error("payment_authority_unavailable");
        if(readCsaPendingSnapshot(window.localStorage,subject)!==fresh.snapshot)throw Error("payment_reference_conflict");
        const saved=fresh.durable;
        if(fresh.open||fresh.outcomes.get(paymentQuote.requestCode)||saved&&saved.phase!=="cancelled"&&(saved.requestCode!==paymentQuote.requestCode||!["prepared","exposed"].includes(saved.phase)||saved.legacy)){
          if(saved?.phase==="prepared"&&!saved.legacy&&fresh.outcomes.get(saved.requestCode)===null){
            if(!cancelCsaPrepared(window.localStorage,subject,saved.requestCode,fresh.snapshot,false))throw Error("payment_reference_conflict");
          }
          if(known){
            try{saveCsaPending(window.localStorage,subject,known,fresh.snapshot,known.requestCode===saved?.requestCode?known.requestCode:undefined);}catch{/* Exact owner evidence stays in memory; never replace a newer snapshot. */}
          }
          transitionAttempt(null);setQuote(null);setSubmittedQuote(null);setUncertain(true);setStep("pending");pending.retry();return false;
        }
        let raw=fresh.snapshot;
        transitionAttempt({requestCode:paymentQuote.requestCode,phase:"prepared"});
        if(saved?.phase!=="exposed"){
          const expected=csaPreparedSnapshot(subject,paymentQuote.requestCode,raw,"prepared");
          if(!saveCsaSubmitted(window.localStorage,subject,paymentQuote.requestCode,raw,"prepared")||
            readCsaPendingSnapshot(window.localStorage,subject)!==expected)throw Error("payment_storage_unavailable");
          raw=expected;
        }
        if(!owns()||!contextCurrent())return false;
        if(!valid()){
          if(raw&&resolveCsaPaymentAttempt(raw,{subject})?.phase==="prepared"&&!cancelCsaPrepared(window.localStorage,subject,paymentQuote.requestCode,raw,false))throw Error("payment_storage_unavailable");
          transitionAttempt(null);setQuote(null);setStep("account");pending.retry();return false;
        }
        const exposedSnapshot=csaPreparedSnapshot(subject,paymentQuote.requestCode,raw,"exposed");
        if(!saveCsaSubmitted(window.localStorage,subject,paymentQuote.requestCode,raw,"exposed")||
          readCsaPendingSnapshot(window.localStorage,subject)!==exposedSnapshot)throw Error("payment_storage_unavailable");
        pendingBoundary.current?.primePrepared?.(fresh,paymentQuote.requestCode,exposedSnapshot);
        transitionAttempt({requestCode:paymentQuote.requestCode,phase:"exposed"});setStep("payment");setError("");return true;
      });
    }catch(value){
      if(owns()&&contextCurrent()){setError(value instanceof Error&&["payment_coordination_unavailable","payment_attempt_busy","payment_authority_unavailable"].includes(value.message)?value.message:"payment_storage_unavailable");pending.retry();}
      return false;
    }finally{
      if(owns()){
        preparationRef.current=null;
        // Only retire this operation's preparing marker. A later phase may already have durable evidence.
        if(financialAttempt.current===operation){
          transitionAttempt(previous?.requestCode===operation.requestCode&&previous.phase!=="preparing"
            ?previous:{requestCode:operation.requestCode,phase:"storage_blocked"});
        }
        setBusy(false);
      }
    }
  };
  const restoreReservation=async()=>{
    const proof=reservationRef.current;
    const valid=()=>!!proof&&reservationRef.current===proof&&!proof.invoked&&actionCurrent()&&proof.subject===subject&&
      proof.binding===actionBoundary.current?.auth.session?.binding&&canPurchase(true,true);
    if(!valid()||confirmingRef.current||cancellationRef.current||preparationRef.current)return;
    cancellationRef.current=true;setBusy(true);setError("");
    try{
      await withCsaAttemptLock(window,subject,async()=>{
        if(!valid())throw Error("payment_reference_conflict");
        const fresh=await readCsaRecovery(window,subject,ui.locale,financialAttempt.current,null,proof!.requestCode,valid,{retired});
        if(valid()&&fresh.open)setConfirmation(fresh.open);
        if(!valid()||fresh.error||fresh.cleanupError||!fresh.storageAvailable||fresh.open||fresh.outcomes.get(proof!.requestCode)||
          fresh.preparations.length||fresh.rejections.length||fresh.unresolvedCodes.some(code=>code!==proof!.requestCode)||
          fresh.snapshot!==proof!.expectedSnapshot)throw Error("payment_reference_conflict");
        if(!restoreCsaUndispatched(window.localStorage,subject,proof!.requestCode,proof!.operationId,proof!.previousSnapshot,proof!.expectedSnapshot))throw Error("payment_reference_conflict");
        // Restore only the original exposure; this action never invokes confirmation or creates a quote.
        const originalSelection=quoteIntent.current?.selection===selectionIdentity;
        const canShow=originalSelection&&quoteMatchesAddress(proof!.quote,actionBoundary.current)&&!csaQuoteExpired(proof!.quote.expiresAt);
        reservationRef.current=null;setRepairableReservation(null);setQuote(canShow?proof!.quote:null);setSubmittedQuote(null);
        transitionAttempt({requestCode:proof!.requestCode,phase:"exposed"});if(canShow)setStep("payment");pending.retry();
      });
    }catch{if(mounted.current){setError("payment_cleanup_failed");pending.retry();}}
    finally{cancellationRef.current=false;if(mounted.current)setBusy(false);}
  };
  const confirmTransfer=async(paymentQuote:CsaQuote,recoveryAction=false)=>{
    const attempt=financialAttempt.current,proof=reservationRef.current;
    const valid=()=>actionCurrent()&&canPurchase(recoveryAction)&&financialAttempt.current===attempt&&
      quoteMatchesAddress(paymentQuote,actionBoundary.current)&&!csaQuoteExpired(paymentQuote.expiresAt)&&
      (recoveryAction
        ?attempt?.phase==="unresolved"&&proof?.invoked&&proof.quote===paymentQuote&&reservationRef.current===proof&&
          proof.binding===actionBoundary.current?.auth.session?.binding
        :attempt?.phase==="exposed"&&activeQuote.current===paymentQuote);
    const eligible=(latest:typeof pending|null)=>recoveryUsable(latest)&&latest.snapshot===pending.snapshot&&
      !latest.open&&!isCsaOpen(visibleRequest)&&!latest.outcomes.get(paymentQuote.requestCode)&&
      !latest.rejections.length&&
      (recoveryAction
        ?latest.submittedRequestCodes.includes(paymentQuote.requestCode)&&
          latest.submittedRequestCodes.every(code=>code===paymentQuote.requestCode)&&!latest.preparations.length
        :!latest.submittedRequestCodes.length&&latest.preparations.every(item=>item.requestCode===paymentQuote.requestCode&&!item.legacy));
    if(!attempt||attempt.requestCode!==paymentQuote.requestCode||confirmingRef.current||cancellationRef.current||
      preparationRef.current||!actionCurrent())return;
    if(csaQuoteExpired(paymentQuote.expiresAt)){setError("csa_payment_quote_expired");pending.retry();return;}
    if(!valid()||!eligible(pendingBoundary.current))return;
    confirmingRef.current=true;setBusy(true);setError("");setRepairableReservation(null);
    try{
      await withCsaAttemptLock(window,subject,async()=>{
        if(!valid()||!eligible(pendingBoundary.current))throw Error("payment_reference_conflict");
        const storage=window.localStorage;
        const raw=readCsaPendingSnapshot(storage,subject),saved=resolveCsaPaymentAttempt(raw,{subject});
        if(!raw||raw!==pending.snapshot||!saved||saved.legacy||saved.requestCode!==paymentQuote.requestCode||
          saved.phase!==(recoveryAction?"submitted":"exposed")||recoveryAction&&saved.operationId!==proof?.operationId)
          throw Error("payment_reference_conflict");
        let reservation:typeof reservationRef.current=null;
        if(!recoveryAction){
          const operationId=crypto.randomUUID();
          reservation={subject,requestCode:paymentQuote.requestCode,operationId,previousSnapshot:raw,
            expectedSnapshot:csaSubmissionSnapshot(subject,paymentQuote.requestCode,raw,operationId),
            binding:actionBoundary.current?.auth.session?.binding,quote:paymentQuote,invoked:false};
          reservationRef.current=reservation;
          if(!saveCsaSubmitted(storage,subject,paymentQuote.requestCode,raw,"submitted",undefined,operationId))
            throw Error("payment_storage_unavailable");
        }
        // Replay retains the existing exact reservation; the original operation ID is never replaced.
        const dispatchedSnapshot=readCsaPendingSnapshot(storage,subject);
        if(!dispatchedSnapshot||dispatchedSnapshot!==(reservation?.expectedSnapshot??raw)||
          reservation&&reservationRef.current!==reservation||!valid()||!eligible(pendingBoundary.current))
          throw Error("payment_storage_unavailable");
        const operationId=reservation?.operationId??proof?.operationId;
        const dispatchedDraft=continuation.current;
        const dispatchedPage=capturePageSession();
        const resultOwnerCurrent=()=>{
          const boundary=actionBoundary.current;
          return mounted.current&&documentActive.current&&boundary?.owner===subject&&
            (!dispatchedPage||isPageSessionCurrent(dispatchedPage))&&
            (boundary.auth.status==="checking"||boundary.auth.status==="authenticated"&&
              boundary.auth.session?.subject===subject&&boundary.auth.session.binding===actionBinding);
        };
        transitionAttempt({requestCode:paymentQuote.requestCode,phase:"in_flight",operationId});setSubmittedQuote(paymentQuote);
        let settled:CsaSubmittedAttempt={requestCode:paymentQuote.requestCode,phase:"unresolved",operationId};
        try{
          if(reservation)reservation.invoked=true; // No asynchronous work may separate this boundary from invocation.
          const result=await confirmCsaTransfer(paymentQuote.quoteToken);
          if(!resultOwnerCurrent())return;
          if(result.requestCode!==paymentQuote.requestCode)throw new AccountApiError("invalid_response",502);
          if(actionCurrent()&&continuation.current===dispatchedDraft){
            try{if(dispatchedDraft)clearCheckoutContinuation(window.sessionStorage,dispatchedDraft);if(checkoutHasResume(window.location.pathname+window.location.search))clearResume();}catch{/* Outcome is independent of editable storage. */}
            continuation.current=null;setContinuationReady("");setStep("pending");
          }
          setConfirmation(result);
        }catch(value){
          if(!resultOwnerCurrent())return;
          const rejected=csaConfirmationRejection(value,recoveryAction);
          setError(value instanceof Error?value.message:"request_failed");
          if(rejected){
            settled={requestCode:paymentQuote.requestCode,phase:"rejected",rejectionCode:rejected.code,operationId};
            if(pageActive())try{saveCsaSubmitted(storage,subject,paymentQuote.requestCode,dispatchedSnapshot,"rejected",rejected.code);}catch{/* Exact memory evidence remains; newer storage survives. */}
            if(actionCurrent()){
              if(rejected.correction==="account")void refreshResource("address");
              if(rejected.correction==="voucher")voucher.invalidate(couponErrorMessage(rejected.code,ui.locale,"csa"));
              setQuote(null);setSubmittedQuote(null);setTermsAcceptance({documentKey:"",keys:[],submitted:false});
            }
          }
        }finally{
          const boundary=actionBoundary.current;
          if(mounted.current&&boundary?.owner===subject&&(boundary.auth.status==="checking"||
            boundary.auth.status==="authenticated"&&boundary.auth.session?.subject===subject&&boundary.auth.session.binding===actionBinding))transitionAttempt(settled);
        }
      });
    }catch(value){
      if(mounted.current){
        const proof=reservationRef.current;
        if(proof&&!proof.invoked)setRepairableReservation({
          requestCode:proof.requestCode,binding:proof.binding,expectedSnapshot:proof.expectedSnapshot
        });
        setError(value instanceof Error&&["payment_reference_conflict","payment_coordination_unavailable","payment_attempt_busy"].includes(value.message)?value.message:"payment_storage_unavailable");
      }
    }
    finally{confirmingRef.current=false;if(mounted.current){setBusy(false);pending.retry();}}
  };
  useEffect(()=>{
    if(!submitted||!["prepared","exposed","preparing","storage_blocked"].includes(submitted.phase)||pending.readId?.durable?.requestCode!==submitted.requestCode||pending.readId.durable.phase!=="cancelled")return;
    const epoch=navigationEpoch.current;let active=true;
    queueMicrotask(()=>{if(active&&epoch===navigationEpoch.current&&!confirmingRef.current)resetEditable("account");});
    return()=>{active=false;};
  },[submitted,pending.readId,resetEditable]);
  const inFlight=submitted?.phase==="in_flight";
  const knownCodes=new Set([...pending.outcomes].filter(([,value])=>!!value).map(([code])=>code));
  if(confirmation)knownCodes.add(confirmation.requestCode);
  const unresolvedCodes=pending.submittedRequestCodes.filter(code=>!knownCodes.has(code));
  const prepared=pending.preparations;
  const durablePrepared=prepared.find(item=>!item.legacy&&item.requestCode===pending.readId?.durable?.requestCode);
  // Once official recovery succeeds, a quote that never reached storage cannot block terminal dismissal.
  const durableAttempt=pending.readId?.durable;
  const supersededQuote=submitted?.phase==="storage_blocked"&&pending.reconciled&&!pending.cleanupError&&!!pending.current&&
    (!durableAttempt||durableAttempt.phase==="cancelled");
  const memoryPrepared=!supersededQuote&&submitted&&["prepared","preparing","storage_blocked"].includes(submitted.phase)&&!knownCodes.has(submitted.requestCode)?submitted:null;
  const cancellation=memoryPrepared&&["preparing","storage_blocked"].includes(memoryPrepared.phase)&&!busy?memoryPrepared:typeof window!=="undefined"&&window.navigator?.locks?(durablePrepared??(!pending.readId?.durable||pending.readId.durable.phase==="cancelled"?memoryPrepared:null)):null;
  const rejected=pending.rejected;
  const recoveryCodes=[...new Set([...unresolvedCodes,...prepared.map(item=>item.requestCode),...pending.rejections.map(item=>item.requestCode),...(memoryPrepared?[memoryPrepared.requestCode]:[])])].filter(code=>!knownCodes.has(code));
  const effective=pending.attempts.find(item=>item.requestCode===quote?.requestCode);
  const replayAttempt=durableAttempt;
  const replayQuote=!resumeProblem&&submitted?.phase==="unresolved"&&submitted.operationId&&
    replayAttempt?.operationId===submitted.operationId&&replayAttempt.requestCode===submitted.requestCode&&
    replayAttempt.phase==="submitted"&&!replayAttempt.legacy&&
    submittedQuote&&!csaQuoteExpired(submittedQuote.expiresAt)&&pending.reconciled&&pending.storageAvailable&&
    !pending.error&&!pending.cleanupError&&!pending.open&&!rejected&&!isCsaOpen(visibleRequest)&&
    storageSnapshot===pending.snapshot&&quoteMatchesAddress(submittedQuote,{address,addressState})&&
    unresolvedCodes.length>0&&unresolvedCodes.every(code=>code===submittedQuote.requestCode)&&!prepared.length?submittedQuote:null;
  let currentExposure=false;
  if(quote&&storageSnapshot===pending.snapshot)try{const stored=resolveCsaPaymentAttempt(storageSnapshot,{subject});currentExposure=!!stored&&stored.requestCode===quote.requestCode&&stored.phase==="exposed"&&!stored.legacy;}catch{/* Malformed or unavailable storage cannot expose bank instructions. */}
  const recoveryStorageError=!!pending.storageProblem||pending.storageAvailable===false;
  const storageActionError=["payment_storage_unavailable","payment_reference_conflict","payment_coordination_unavailable","payment_attempt_busy"].includes(error);
  const actionSyncError=storageActionError||error==="payment_authority_unavailable";
  const exposedPayment=!storageActionError&&currentExposure&&step==="payment"&&quote&&submitted?.phase==="exposed"&&effective?.phase==="exposed"&&!effective.legacy&&pending.reconciled&&pending.storageAvailable&&!pending.error&&!pending.cleanupError&&!pending.open&&!rejected&&!unresolvedCodes.length&&prepared.every(item=>item.requestCode===quote.requestCode)&&!csaQuoteExpired(quote.expiresAt);
  const proof=repairableReservation;
  const canRestore=!!proof&&proof.binding===auth.session?.binding&&!knownCodes.has(proof.requestCode)&&!pending.open&&storageSnapshot===proof.expectedSnapshot&&!!window.navigator?.locks;
  const currentRecovery=pending.reconciled&&pending.storageAvailable===true&&!pending.error&&!pending.cleanupError&&
    storageSnapshot===pending.snapshot;
  const canCancel=cancellation&&!inFlight&&!unresolvedCodes.length&&
    (currentRecovery||["preparing","storage_blocked"].includes(cancellation.phase));
  const recovery=<AccountCsaRecoveryStep locale={ui.locale} requestCodes={recoveryCodes}
    undispatched={canRestore} rejectionCode={rejected?.rejectionCode} storageError={storageActionError||recoveryStorageError}
    prepared={prepared.length>0||!!memoryPrepared} busy={busy} error={continuationError||(error?L("csa.recoveryActionFailed"):undefined)}
    cancellationCode={cancellation?.requestCode} cancellationExposed={cancellation?.phase==="exposed"}
    onCancel={canCancel?noTransfer=>void cancelPreparation(cancellation.requestCode,noTransfer):undefined}
    onRetry={canRestore?()=>void restoreReservation():quote&&memoryPrepared?()=>void preparePayment(quote,editableGeneration,navigation.epoch)
      :()=>{if(storageActionError)setError("");pending.retry();}}
    onReplay={replayQuote?()=>void confirmTransfer(replayQuote,true):undefined}
    onCorrectAccount={(rejected||prepared.length>0)&&current&&currentRecovery&&!pending.open&&!pending.unresolved
      ?()=>openAccount(!data.profile.name.trim()||!data.profile.phone.trim()):undefined}
    discounts={rejected?.rejectionCode?.startsWith("coupon_")?<DiscountCodeField id="csaRecoveryDiscountCode" locale={ui.locale}
      value={voucher.code} disabled={!!feedback} loading={voucher.loading} applyDisabled={!current}
      error={couponErrorMessage(rejected.rejectionCode,ui.locale,"csa")} onChange={voucher.change} onClear={voucher.clear}
      onApply={()=>void voucher.apply()}/>:undefined} csaHref={csaHref}/>;
  const showPackagesWhileChecking=rechecking&&step==="choose"&&!confirmation&&!pending.value&&!submitted;
  if(feedback&&!showPackagesWhileChecking)return feedback;
  // A single presentation decision: exact open authority wins; terminal history cannot obscure blockers.
  if(visibleRequest&&(isCsaOpen(visibleRequest)||!recoveryCodes.length||pending.error||pending.cleanupError||actionSyncError))return <AccountCsaPendingStep
    locale={ui.locale} confirmation={visibleRequest} trackerHref={trackerHref} csaHref={csaHref} recovery={recoveryCodes.length?recovery:undefined}
    error={error==="payment_cleanup_failed"?L("csa.recoveryActionFailed"):undefined} busy={busy}
    onRetrySync={pending.error||pending.cleanupError||recoveryStorageError||actionSyncError||error==="payment_cleanup_failed"
      ?()=>{if(actionSyncError)setError("");pending.retry();}:undefined}
    onDismiss={!isCsaOpen(visibleRequest)&&currentRecovery&&!actionSyncError&&!inFlight&&!recoveryCodes.length
      ?()=>void dismissRequest(visibleRequest.requestCode):undefined}/>;
  if(subject&&(pending.error||pending.cleanupError))return recoveryCodes.length?recovery:<AccountCsaPendingSyncError locale={ui.locale} onRetry={pending.retry} storageError={recoveryStorageError}/>;
  if(inFlight||submitted?.phase==="preparing"&&busy)return <Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-account-package-selection"><DataState kind="loading" title={L("state.loadingTitle")}/></Section>;
  if((recoveryCodes.length||submitted?.phase==="storage_blocked")&&!exposedPayment)return recovery;
  if(hasPersistedRequest&&!showPackagesWhileChecking&&!exposedPayment)return <Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-account-package-selection"><DataState kind="loading" title={L("state.loadingTitle")}/></Section>;
  if(uncertain)return <Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-account-package-selection"><DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={{label:L("common.retry"),onClick:pending.retry}}/>{pending.ready&&!submitted&&quote&&!csaQuoteExpired(quote.expiresAt)&&<Button onClick={()=>{setUncertain(false);setStep("payment");}}>{L("csa.confirmTransfer")}</Button>}{pending.ready&&!submitted&&(!quote||csaQuoteExpired(quote.expiresAt))&&<Button onClick={()=>{setUncertain(false);setQuote(null);setStep("account");setTermsAcceptance({documentKey:"",keys:[],submitted:false});}}>{L("csa.back")}</Button>}</Section>;
  if(resumeProblem)return <DataState kind="error" title={continuationError||CHECKOUT_CONTINUATION_COPY[ui.locale].expired} action={{label:CHECKOUT_CONTINUATION_COPY[ui.locale].restart,onClick:()=>{
    if(!continuationOwnerCurrent()||navigation.epoch!==navigationEpoch.current||window.location.pathname+window.location.search!==currentHref)return;
    clearRejectedResume();setResumeProblem(false);setContinuationError("");
  }}}/>;
  if(status==="loading")return <Section title={L("csa.selectionTitle")} className="benefit-section csa-account-package-selection"><DataState kind="loading" title={L("state.loadingTitle")} description={L("csa.selectionLoading")}/></Section>;
  if(status==="error")return <Section title={L("csa.selectionTitle")} className="benefit-section csa-account-package-selection"><DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={{label:L("common.retry"),onClick:retry}}/></Section>;
  if(!packages?.length)return <Section title={L("csa.selectionTitle")} className="benefit-section csa-account-package-selection"><DataState title={L("csa.noPackagesAvailable")} description={L("csa.noPackagesAvailableDesc")} icon="leaf"/></Section>;

  const back=()=>{setEditableGeneration(++generation.current);preparationRef.current=null;quoteSubmitting.current=false;activeQuote.current=null;setBusy(confirmingRef.current);if(step==="payment"){setStep("account");pending.retry();return;}setError("");setStep(step==="account"?"choose":step==="terms"?"account":"terms");};
  const discounts=<DiscountCodeField id="csaDiscountCode" locale={ui.locale} value={guestMode||feedback?"":voucher.code} disabled={guestMode||!!feedback} loading={!feedback&&voucher.loading} applyDisabled={!current} error={feedback?undefined:voucher.error} signInHref={guestMode?siteAuthHref("login",ui.locale,exactHref):undefined} onChange={voucher.change} onClear={voucher.clear} onApply={()=>void voucher.apply()}/>;
  if(step==="account")return <><AccountCsaAccountStep locale={ui.locale} profile={data.profile} address={address} addressLoading={addressState!=="ready"&&addressState!=="error"} addressError={addressState==="error"} addressEditRef={addressEditRef} onRetryAddress={()=>void refreshResource("address")} onEditAddress={openAddressDialog} onEditProfile={()=>openAccount(true)} discounts={continuationReady&&voucher.code?discounts:undefined} canContinue={voucher.ready&&!voucher.loading} error={continuationError||(error?L(csaPurchaseErrorKey(error)):"")} onBack={back} onContinue={()=>{
    const latest=pendingBoundary.current,boundary=actionBoundary.current;
    if(actionCurrent()&&!financialAttempt.current&&canPurchase()&&recoveryUsable(latest)&&latest.ready&&!latest.open&&
      boundary?.addressState==="ready"&&csaAccountReview(boundary.address).complete)setStep("terms");
  }}/>{overlays}</>;

  if(step==="terms"){
    const document=terms.document;
    const updateAcceptance=(update:(keys:string[])=>string[],submitted=termsSubmitted)=>{if(!document)return;setTermsAcceptance({documentKey:csaTermsAcceptanceKey(document),keys:update(acceptedTerms),submitted});};
    const toggle=(id:string,checked:boolean)=>{setError("");updateAcceptance(keys=>checked?[...new Set([...keys,id])]:keys.filter(item=>item!==id));};
    const createQuote=async()=>{
      const latest=pendingBoundary.current,currentAction=actionBoundary.current;
      if(!actionCurrent()||currentAction?.step!=="terms"||!currentAction.catalogReady||
        currentAction.termsKey!==termsDocumentKey||cancellationRef.current||confirmingRef.current||
        preparationRef.current||financialAttempt.current||!recoveryUsable(latest)||!latest.ready||latest.open||
        latest.value&&!retired?.has(canonicalCsaRequestCode(latest.value.requestCode)??"")||!canPurchase()||quoteSubmitting.current||
        !current||!document)return;
      updateAcceptance(keys=>keys,true);
      setError("");
      if(!currentAction.accepted)return;
      try{
        const actual=readCsaPendingSnapshot(window.localStorage,subject);
        if(actual!==latest.snapshot||resolveCsaSubmittedReference(actual,{subject})){pending.retry();return;}
      }catch{pending.retry();return;}
      if(currentAction?.addressState!=="ready"||!csaAccountReview(currentAction.address).complete){setStep("account");return;}
      if(!currentAction.voucherReady||!voucher.ready||voucher.loading){setStep("choose");return;}
      if(currentAction.appliedVoucher!==appliedVoucher)return;
      const request=generation.current;
      const quoteEpoch=navigationEpoch.current;
      quoteIntent.current={generation:request,epoch:quoteEpoch,href:window.location.pathname+window.location.search,binding:auth.session?.binding,selection:selectionIdentity};
      quoteSubmitting.current=true;
      setBusy(true);
      try{
        const result=await createCsaPaymentQuote({...current,locale:ui.locale,termsVersion:document.version,termsHash:document.hash,...(voucher.applied?{couponCode:voucher.applied.coupon.code}:{})});
        if(!actionCurrent()||request!==generation.current||actionBoundary.current?.termsKey!==termsDocumentKey||
          !actionBoundary.current.accepted||actionBoundary.current.appliedVoucher!==appliedVoucher)return;
        if(voucher.applied&&(result.coupon?.discountAmount!==voucher.applied.coupon.discountAmount||result.coupon.customerPayableTotal!==voucher.applied.coupon.customerPayableTotal||JSON.stringify(result.summary)!==JSON.stringify(voucher.applied.summary))){
          voucher.invalidate(VOUCHER_COPY[ui.locale].changed);
          setStep("choose");
          return;
        }
        setQuote(result);
        await preparePayment(result,request,quoteEpoch);
      }catch(value){
        if(!mounted.current||request!==generation.current)return;
        const code=value instanceof AccountApiError?value.code:value instanceof Error?value.message:"request_failed";
        if(code.startsWith("coupon_")){voucher.invalidate(couponErrorMessage(code,ui.locale,"csa"));setStep("choose");return;}
        setError(code);
        if(code==="csa_purchase_request_open_exists"){setUncertain(true);pending.retry();}
        if(code==="csa_purchase_auth_account_incomplete"){setQuote(null);setStep("account");void refreshResource("address");}
        if(code==="csa_purchase_terms_changed"){setTermsAcceptance({documentKey:"",keys:[],submitted:false});terms.retry();}
      }finally{
        if(mounted.current&&request===generation.current){quoteSubmitting.current=false;setBusy(false);}
      }
    };
    return <AccountCsaTermsStep locale={ui.locale} status={terms.status} document={document} acceptedTerms={acceptedTerms} submitted={termsSubmitted} busy={busy} error={error} onToggle={toggle} onToggleAll={checked=>{setError("");updateAcceptance(()=>checked&&document?document.content.sections.map(section=>section.key):[]);}} onBack={back} onRetry={terms.retry} onCreatePayment={()=>void createQuote()}/>;
  }
  if(step==="payment"&&quote&&current){
      if(addressState==="loading")return <DataState kind="loading" title={L("state.loadingTitle")}/>;
      const addressMatches=quoteMatchesAddress(quote,{address,addressState});
      if(!addressMatches||error==="csa_payment_quote_identity_mismatch")return <Section title={L("csa.paymentTitle")} className="benefit-section csa-purchase-step">
        <DataState kind="error" title={L("csa.quoteAddressChanged")} action={busy?undefined:{label:L("csa.reviewDeliveryAddress"),onClick:()=>{
          if(financialAttempt.current)openAccount(!data.profile.name.trim()||!data.profile.phone.trim());
          else{setQuote(null);setError("");setStep("account");void refreshResource("address");}
        }}}/>
      </Section>;
    if(!exposedPayment)return recovery;
    return <AccountCsaPaymentStep locale={ui.locale} quote={quote} busy={busy} error={error} onBack={back} onConfirm={()=>confirmTransfer(quote)} recovery={recovery}/>;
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
    notice={invalidSelection||selectionUnavailable||continuationError
      ?<p className="help-error" role="alert">{invalidSelection||selectionUnavailable?CHECKOUT_CONTINUATION_COPY[ui.locale].invalidSelection:continuationError}</p>
      :!guestMode&&!feedback&&navigation.context.proceed&&pending.ready&&addressState==="error"
        ?<DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={{label:L("common.retry"),onClick:()=>void refreshResource("address")}}/>
        :undefined}
    onContinue={feedback?undefined:proceed}
  />{overlays}</>;
}

export function AccountCsaAccountStep({locale,profile,address,addressLoading=false,addressError=false,addressEditRef,onRetryAddress,onEditAddress,onEditProfile,discounts,canContinue=true,error,onBack,onContinue}:{locale:Locale;profile:Pick<Profile,"email"|"name"|"phone">;address?:Address;addressLoading?:boolean;addressError?:boolean;addressEditRef?:RefObject<HTMLButtonElement|null>;onRetryAddress?:()=>void;onEditAddress:()=>void;onEditProfile:()=>void;discounts?:ReactNode;canContinue?:boolean;error?:string;onBack:()=>void;onContinue:()=>void}){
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
          {review.complete?<Button disabled={!canContinue} onClick={onContinue}>{L("csa.continue")}<Icon name="arrow" size={16}/></Button>:missingContact?<Button onClick={onEditProfile}>{L(missingContact==="phone"?"profile.addPhone":"profile.addName")}</Button>:<Button ref={addressEditRef} onClick={onEditAddress}>{L("csa.editAccount")}</Button>}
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

export function AccountCsaPaymentStep({locale,quote,busy,error,onBack,onConfirm,recovery}:{locale:Locale;quote:CsaQuote;busy:boolean;error:string;onBack:()=>void;onConfirm:()=>void;recovery?:ReactNode}){
  const L=(key:string,vars?:Record<string,string|number>)=>copyText(locale,key,vars);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[]);
  const expired=csaQuoteExpired(quote.expiresAt,now);
  if(expired)return <div className="benefits-page csa-account-package-selection"><Steps locale={locale} current="payment"/><Section title={L("csa.paymentTitle")} className="benefit-section csa-purchase-step">
    <DataState kind="error" title={L("csa.quoteExpiredError")} action={busy?undefined:{label:L("csa.back"),onClick:onBack}}/>{recovery}
  </Section></div>;
  const qrUrl=csaVietQrImageUrl(quote);
  const transferReady=Boolean(quote.payment.bankName&&quote.payment.accountNumber&&quote.payment.accountName&&quote.payment.transferContent&&quote.payment.amount===quote.summary.initialPaymentAmount);
  return <div className="benefits-page csa-account-package-selection"><Steps locale={locale} current="payment"/><Section title={L("csa.paymentTitle")} className="benefit-section csa-purchase-step"><BankTransferPanel qrUrl={qrUrl} bankName={quote.payment.bankName} accountNumber={quote.payment.accountNumber} accountName={quote.payment.accountName} transferContent={quote.payment.transferContent} amount={csaMoney(quote.payment.amount,locale)} busy={busy} total={quote.summary.paymentType==="installment"?{label:quote.coupon?(locale==="vi"?"Tổng cần thanh toán":"Total payable"):L("csa.contractTotal"),value:csaMoney(quote.coupon?.customerPayableTotal??quote.summary.totalAmount,locale)}:undefined} labels={{bank:L("csa.bank"),account:L("csa.accountNumber"),name:L("csa.accountName"),content:L("csa.transferContent"),amount:L(quote.summary.paymentType==="installment"?"csa.firstPayment":"csa.paymentAmount"),copyAccount:L("csa.copyAccountNumber"),copyContent:L("csa.copyTransferContent"),copied:L("csa.copied"),qrAlt:L("csa.qrAlt"),qrFailed:L("csa.qrUnavailable")}}/><p className="csa-quote-expiry">{L("csa.quoteExpires")}: {formatDateTime(quote.expiresAt)}</p>{error&&<p className="help-error" role="alert">{error.startsWith("coupon_")?couponErrorMessage(error,locale,"csa"):L(csaPurchaseErrorKey(error))}</p>}<div className="csa-purchase-actions"><Button variant="outline" disabled={busy} onClick={onBack}><Icon name="back" size={16}/>{L("csa.back")}</Button><Button loading={busy} disabled={busy||!transferReady} onClick={onConfirm}>{L("csa.confirmTransfer")}</Button></div>{recovery}</Section></div>;
}

export function AccountCsaRecoveryStep({locale,requestCodes,rejectionCode,storageError=false,prepared=false,undispatched=false,busy=false,error,cancellationCode,cancellationExposed=false,onCancel,onRetry,onReplay,onCorrectAccount,discounts,csaHref}:{locale:Locale;requestCodes:string[];rejectionCode?:string;storageError?:boolean;prepared?:boolean;undispatched?:boolean;busy?:boolean;error?:string;cancellationCode?:string;cancellationExposed?:boolean;onCancel?:(noTransfer:boolean)=>void;onRetry:()=>void;onReplay?:()=>void;onCorrectAccount?:()=>void;discounts?:ReactNode;csaHref?:string}){
 const L=(key:string)=>copyText(locale,key);
 const [acknowledgement,setAcknowledgement]=useState<{code:string;checked:boolean}>({code:"",checked:false});
 const acknowledged=acknowledgement.code===cancellationCode&&acknowledgement.checked;
 const correctionMessage=rejectionCode?.startsWith("coupon_")?couponErrorMessage(rejectionCode,locale,"csa"):rejectionCode==="csa_payment_quote_identity_mismatch"?L("csa.quoteAddressChanged"):rejectionCode==="csa_purchase_auth_account_incomplete"?L("csa.profileIncomplete"):null;
 return <Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-account-package-selection">
  <DataState kind={prepared?undefined:"error"} title={L(prepared?"csa.preparedTitle":"state.failedTitle")} description={L(undispatched?"csa.reservationNotDispatched":storageError?"csa.paymentStorageUnavailable":rejectionCode?"csa.creationRejected":prepared?"csa.preparedDescription":"csa.submittedUnresolved")} action={busy?undefined:{label:L("common.retry"),onClick:()=>{if(!busy)onRetry();}}}/>
  {requestCodes.map(code=><div className="csa-status-line" key={code}><span>{L("csa.requestCode")}</span><strong>{code}</strong></div>)}
  {error&&<p className="help-error" role="alert">{error}</p>}{correctionMessage&&<p className="help-error" role="alert">{correctionMessage}</p>}
  {prepared&&!onCancel&&<p className="csa-notice">{L("csa.preparedSupport")}</p>}
  {onCancel&&cancellationExposed&&<label className="csa-term-item"><input type="checkbox" checked={acknowledged} disabled={busy} onChange={event=>setAcknowledgement({code:cancellationCode??"",checked:event.target.checked})}/><span>{L("csa.confirmNoTransfer")}</span></label>}
  {discounts}<div className="csa-purchase-actions">
   {onCancel&&<Button variant="outline" disabled={busy||cancellationExposed&&!acknowledged} loading={busy} onClick={()=>onCancel(cancellationExposed?acknowledged:false)}>{L("csa.cancelPrepared")}</Button>}
   {onReplay&&<Button disabled={busy} onClick={onReplay}>{L("csa.confirmTransfer")}</Button>}
   {onCorrectAccount&&<Button variant="outline" disabled={busy} onClick={onCorrectAccount}>{L("csa.reviewDeliveryAddress")}</Button>}
   {csaHref&&<ActionLink variant="outline" href={csaHref}>{L("csa.backToProgram")}</ActionLink>}
   <ActionLink variant="outline" href="#site-contact">{L("csa.contactSupport")}</ActionLink>
  </div>
 </Section>;
}

export function AccountCsaPendingStep({locale,confirmation,onTrack,onDismiss,onRetryRecovery,onRetrySync,recoveryCodes=[],recovery,error,busy=false,trackerHref,csaHref}:{locale:Locale;confirmation:CsaPurchaseConfirmation|CsaPurchaseStatus;onTrack?:()=>void;onDismiss?:()=>void;onRetryRecovery?:()=>void;onRetrySync?:()=>void;recoveryCodes?:string[];recovery?:ReactNode;error?:string;busy?:boolean;trackerHref?:string;csaHref?:string}){
  const L=(key:string,vars?:Record<string,string|number>)=>copyText(locale,key,vars);
  const approved=confirmation.status==="approved",rejected=confirmation.status==="rejected",expired=confirmation.status==="expired";
  const waiting=!approved&&!rejected&&!expired;
  const statusKey=approved?"csa.requestApproved":rejected?"csa.requestRejected":expired?"csa.requestExpired":"csa.pendingTitle";
  const descriptionKey=approved?"csa.approvedScheduledDescription":rejected?"csa.rejectedDescription":"csa.expiredDescription";
  const statusTone=approved?"completed":rejected||expired?"error":"processing";
  const tracker=confirmation as CsaPurchaseStatus;
  return <div className="benefits-page csa-account-package-selection"><Section title={L("csa.pendingRequestTitle")} className="benefit-section csa-purchase-step"><div className="benefit-plan-title"><strong>{confirmation.packageName} · {L("csa.monthCount",{count:confirmation.durationMonths})}</strong><span className={`acc-status ${statusTone}`}>{L(statusKey)}</span></div>{waiting&&<div className="benefit-info-row"><span>{L("csa.requestCode")}</span><strong>{confirmation.requestCode}</strong></div>}{!waiting&&<><div className="benefit-detail-grid"><div className="benefit-info-row"><span>{L("csa.requestCode")}</span><strong>{confirmation.requestCode}</strong></div><div className="benefit-info-row"><span>{L("csa.paymentAmount")}</span><strong>{csaMoney(confirmation.initialPaymentAmount,locale)}</strong></div><div className="benefit-info-row"><span>{L("csa.paymentStatus")}</span><strong>{L(approved?"csa.requestApproved":rejected?"csa.requestRejected":"csa.requestExpired")}</strong></div>{approved&&tracker.membershipStartDate&&<div className="benefit-info-row"><span>{L("csa.membershipStarts")}</span><strong>{formatDate(tracker.membershipStartDate)}</strong></div>}{rejected&&tracker.rejectionReason&&<div className="benefit-info-row"><span>{L("csa.rejectionReason")}</span><strong>{tracker.rejectionReason}</strong></div>}</div><div className="csa-notice csa-condensed">{L(descriptionKey)}</div></>}{error&&<p className="help-error" role="alert">{error}</p>}{recovery}{onRetrySync&&<DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={busy?undefined:{label:L("common.retry"),onClick:onRetrySync}}/>}{onRetryRecovery&&(recoveryCodes.length?<AccountCsaRecoveryStep locale={locale} requestCodes={recoveryCodes} onRetry={onRetryRecovery}/>:<DataState kind="error" title={L("state.failedTitle")} description={L("csa.submittedUnresolved")} action={{label:L("common.retry"),onClick:onRetryRecovery}}/>)}{(onTrack||trackerHref||csaHref||onDismiss)&&<div className="csa-purchase-actions">{trackerHref?<ActionLink variant="outline" href={trackerHref}>{L("csa.openTracker")}</ActionLink>:onTrack&&<Button variant="outline" onClick={onTrack}>{L("csa.openTracker")}</Button>}{csaHref&&<ActionLink variant="outline" href={csaHref}>{L("csa.backToProgram")}</ActionLink>}{onDismiss&&<Button loading={busy} disabled={busy} onClick={onDismiss}>{L("csa.dismissStatus")}</Button>}</div>}</Section></div>;
}
