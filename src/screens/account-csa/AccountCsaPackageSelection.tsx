"use client";

import {useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode,type RefObject} from "react";
import {Button,DataState,Icon,MoneyLine,Section} from "@/components/UI";
import {DiscountCodeField} from "@/components/DiscountCodeField";
import {CsaPurchaseSteps,type CsaPurchaseStep} from "./CsaPurchaseSteps";
import {useCsaVoucher} from "./useCsaVoucher";
import {couponErrorMessage} from "@/lib/voucher-copy";
import {siteAccountHref,siteAuthHref} from "@/auth/site-auth";
import {csaPurchaseHref,csaPurchaseAuthHref,csaRequestHref,parseCsaPurchaseQuery} from "@/lib/csa-navigation";
import {copyText} from "@/data/account-copy";
import {formatVietnamPhone} from "@/lib/phone-number";
import {useAuth} from "@/auth/AuthProvider";
import {capturePageSession,GUEST_SESSION_BINDING,isPageSessionCurrent,onPageSessionRetired} from "@/auth/public-session-context";
import {AuthEntry} from "@/components/auth/AuthEntry";
import {CHECKOUT_CONTINUATION_KEY,checkoutAddressHref,checkoutContinuationForRoute,checkoutDestination,checkoutHasResume,checkoutRequiresMember,checkoutResumeHref,clearCheckoutResume,clearCheckoutContinuation,saveCheckoutContinuation,updateCheckoutContinuation,type CheckoutContinuation,type CsaContinuationDraft} from "@/account/checkout-continuation";
import {CHECKOUT_CONTINUATION_COPY} from "@/data/checkout-continuation-copy";
import type {CsaVoucherPreview} from "@/account/csa-service";
import {AccountApiError,createCsaPurchaseRequest} from "@/account/csa-service";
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
import {useCsaOpenRequest} from "./useCsaOpenRequest";
import {CsaOpenRequestDialog} from "./CsaOpenRequestDialog";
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

type PurchaseStep=Exclude<CsaPurchaseStep,"payment">;
const NO_TERMS={documentKey:"",keys:[] as string[],submitted:false};

type PurchaseSelectionProps={initialPackageId?:string;initialPackagePage?:number;initialSelection?:CsaSelection|null;initialSelectionInvalid?:boolean;initialSelectionResume?:boolean};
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


export function CsaPurchaseSession({initialPackageId,initialPackagePage=1,initialSelection,initialSelectionInvalid=false,initialSelectionResume=false,subject,feedback,rechecking}:PurchaseSelectionProps & {subject:string;feedback:ReactNode;rechecking:boolean}){
  const {ui,data,refreshResource,accountSessionKey}=useNFV(),auth=useAuth();
  const guestMode=!subject;
  const L=(key:string)=>copyText(ui.locale,key);
  const currentHref=typeof window!=="undefined"?window.location.pathname+window.location.search:csaPurchaseHref(ui.locale,initialPackageId,initialPackagePage);
  const address=data.shippingAddress??undefined;
  const addressState=ui.accountFetchState.address;
  const [resumeVersion,setResumeVersion]=useState(0),[resumeProblem,setResumeProblem]=useState(false);
  const continuation=useRef<CheckoutContinuation|null>(null),continuationRead=useRef("");
  const [continuationReady,setContinuationReady]=useState(""),[continuationError,setContinuationError]=useState("");
  const [invalidSelection,setInvalidSelection]=useState(initialSelectionInvalid);
  const {status,page,retry}=useCsaPackages(ui.locale,initialPackagePage);
  useEffect(()=>{
    const returned=(event:PageTransitionEvent)=>{if(event.persisted){continuationRead.current="";setContinuationReady("");setResumeVersion(value=>value+1);retry();}};
    window.addEventListener("pageshow",returned);return()=>window.removeEventListener("pageshow",returned);
  },[retry]);
  const packages=page?.data;
  const [navigation,setNavigation]=useState(()=>{
    const href=typeof window!=="undefined"?window.location.pathname+window.location.search:initialSelectionResume&&initialSelection?csaPurchaseAuthHref(ui.locale,initialSelection,initialPackagePage):currentHref;
    return {href,context:parseCsaPurchaseQuery(new URL(href,"https://checkout.invalid").searchParams),epoch:0};
  });
  const replaceNavigation=useCallback((href:string,write=true)=>{
    if(write)window.history.replaceState(window.history.state,"",href);
    setNavigation(value=>({href,context:parseCsaPurchaseQuery(new URL(href,"https://checkout.invalid").searchParams),epoch:value.epoch+1}));
  },[]);
  const clearResume=useCallback(()=>clearCheckoutResume({location:window.location,history:{state:window.history.state,replaceState:(_state,_unused,href)=>replaceNavigation(href)}}),[replaceNavigation]);

  // Callbacks that outlive a render act only for the session that created them.
  const live=useRef<{auth:typeof auth;owner:string}>({auth,owner:accountSessionKey}),mounted=useRef(false),generation=useRef(0),busyRef=useRef(false);
  useLayoutEffect(()=>{live.current={auth,owner:accountSessionKey};},[auth,accountSessionKey]);
  useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const pageActive=useCallback(()=>{
    const binding=live.current.auth.session?.binding,session=capturePageSession();
    return !binding||!!session&&session.binding===binding&&isPageSessionCurrent(session);
  },[]);
  const actionCurrent=useCallback(()=>{
    const {auth:latest,owner}=live.current;
    return mounted.current&&!!subject&&latest.status==="authenticated"&&latest.session?.subject===subject&&owner===subject&&pageActive();
  },[subject,pageActive]);

  const [selected,setSelected]=useState<CsaSelection|null>(()=>checkoutHasResume(navigation.href)?null:initialSelection??null);
  // Explicit selections never silently fall back to a different option or plan.
  const preferredPackage=navigation.context.packageId??(navigation.epoch===0?initialPackageId:null);
  const candidate=selected??(!invalidSelection&&!resumeProblem&&!checkoutHasResume(navigation.href)?createCsaSelection(packages??[],preferredPackage):null);
  const current=csaSelectionSummary(packages??[],candidate)?candidate:null;
  const selectionUnavailable=status==="ready"&&!current&&!!(selected||preferredPackage);
  const [dialog,setDialog]=useState<"auth"|"address"|null>(null),triggerRef=useRef<HTMLElement|null>(null),addressEditRef=useRef<HTMLButtonElement|null>(null);
  const exactHref=current?csaPurchaseHref(ui.locale,current.packageId,initialPackagePage,current):csaPurchaseHref(ui.locale,initialPackageId,initialPackagePage);
  const authReturnHref=current?csaPurchaseAuthHref(ui.locale,current,initialPackagePage):exactHref;
  const voucher=useCsaVoucher(current,ui.locale);
  const changeVoucher=voucher.change;
  const [step,setStep]=useState<PurchaseStep>("choose");
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const [termsAcceptance,setTermsAcceptance]=useState<{documentKey:string;keys:string[];submitted:boolean}>(NO_TERMS);
  const terms=useCsaTerms(ui.locale,step==="terms"&&(!feedback||rechecking));
  const termsDocumentKey=terms.document?csaTermsAcceptanceKey(terms.document):"";
  const acceptedTerms=termsAcceptance.documentKey===termsDocumentKey?termsAcceptance.keys:[];
  const termsSubmitted=termsAcceptance.documentKey===termsDocumentKey&&termsAcceptance.submitted;
  const termsAccepted=!!terms.document&&terms.document.content.sections.every(section=>acceptedTerms.includes(section.key));
  const openRequest=useCsaOpenRequest(!guestMode&&!feedback,ui.locale);

  // A new verified session starts the editable flow over.
  const verifiedSession=useRef(auth.session);
  useEffect(()=>{
    if(auth.status!=="authenticated"||verifiedSession.current?.subject===auth.session?.subject&&verifiedSession.current?.binding===auth.session?.binding)return;
    generation.current+=1;
    let active=true;
    queueMicrotask(()=>{if(!active)return;
      verifiedSession.current=auth.session;setBusy(busyRef.current);setTermsAcceptance(NO_TERMS);
      setStep(value=>value==="terms"?"account":value);
    });return()=>{active=false;};
  },[auth.status,auth.session]);

  const clearRejectedResume=useCallback(()=>{
    continuation.current=null;setContinuationReady("");setSelected(null);setInvalidSelection(false);changeVoucher("");
    setTermsAcceptance(NO_TERMS);setStep("choose");
    replaceNavigation(csaPurchaseHref(ui.locale));
  },[changeVoucher,replaceNavigation,ui.locale]);
  const rejectResume=useCallback(()=>{
    clearRejectedResume();setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);
  },[clearRejectedResume,ui.locale]);
  // A draft named by the URL must still be the one this page adopted before any step moves on.
  const canPurchase=()=>{
    if(!actionCurrent())return false;
    const href=window.location.pathname+window.location.search;
    if(!checkoutHasResume(href))return true;
    try{
      const saved=checkoutContinuationForRoute(window.sessionStorage,subject,href);
      if(!saved||!continuation.current||saved.id!==continuation.current.id){rejectResume();return false;}
    }catch{setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);return false;}
    return true;
  };
  const clearDraft=useCallback(()=>{
    try{
      const saved=continuation.current??checkoutContinuationForRoute(window.sessionStorage,subject,window.location.pathname+window.location.search);
      if(saved)clearCheckoutContinuation(window.sessionStorage,saved);
    }catch{/* The URL nonce is retired below, so an unsaved draft cannot be adopted again. */}
    continuation.current=null;setContinuationReady("");
    if(checkoutHasResume(window.location.pathname+window.location.search))clearResume();
  },[subject,clearResume]);

  // While signed in, remember the draft so an expiring session can return to it after sign-in.
  const verifiedEditable=useRef<{page:NonNullable<ReturnType<typeof capturePageSession>>;href:string;draft:CsaContinuationDraft}|null>(null);
  useLayoutEffect(()=>{
    if(auth.status!=="authenticated")return;
    const session=auth.session,pageSession=capturePageSession();
    verifiedEditable.current=subject&&session?.subject===subject&&accountSessionKey===subject&&pageSession&&pageSession.binding===session.binding&&
      isPageSessionCurrent(pageSession)&&status==="ready"&&current&&!invalidSelection&&!resumeProblem&&!checkoutHasResume(currentHref)
      ?{page:pageSession,href:currentHref,draft:{kind:"csa",selection:current,voucher:voucher.code,stage:"account"}}:null;
  },[auth.status,auth.session,subject,accountSessionKey,status,current,invalidSelection,resumeProblem,currentHref,voucher.code]);
  useLayoutEffect(()=>onPageSessionRetired(()=>{
    const restart=csaPurchaseHref(ui.locale);
    if(window.location.pathname!==restart)return;
    const href=window.location.pathname+window.location.search;
    if(checkoutHasResume(href)&&checkoutDestination(href))return;
    const editable=verifiedEditable.current;
    let destination=restart;
    if(editable&&editable.href===href&&editable.page===capturePageSession()){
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
  const addressDialogAvailable=!!current&&!feedback&&!resumeProblem&&auth.status==="authenticated"&&accountSessionKey===subject&&addressRequired&&!busy;
  const activeAddressDialog=dialog==="address"&&addressDialogAvailable&&step==="account";
  useEffect(()=>{
    if(dialog!=="address"||activeAddressDialog)return;
    queueMicrotask(()=>setDialog(value=>value==="address"?null:value));
  },[dialog,activeAddressDialog]);
  const openAddressDialog=()=>{if(actionCurrent()&&addressDialogAvailable)setDialog("address");};

  useEffect(()=>{
    const changed=()=>{
      generation.current+=1;
      const href=window.location.pathname+window.location.search,parsed=parseCsaPurchaseQuery(window.location.search);
      replaceNavigation(href,false);
      continuation.current=null;continuationRead.current="";setContinuationReady("");setResumeProblem(false);setContinuationError("");
      if(!parsed.invalid&&parsed.page!==initialPackagePage){window.location.reload();return;}
      setSelected(checkoutHasResume(href)?null:parsed.selection);setInvalidSelection(parsed.invalid);
      setTermsAcceptance(NO_TERMS);setStep("choose");setDialog(null);setError("");
    };
    const restored=(event:PageTransitionEvent)=>{
      if(!event.persisted)return;
      const href=window.location.pathname+window.location.search;
      if(href!==currentHref){changed();return;}
      replaceNavigation(href,false);
    };
    const hidden=()=>setDialog(null);
    window.addEventListener("popstate",changed);window.addEventListener("pageshow",restored);window.addEventListener("pagehide",hidden);
    return()=>{window.removeEventListener("popstate",changed);window.removeEventListener("pageshow",restored);window.removeEventListener("pagehide",hidden);};
  },[initialPackagePage,currentHref,replaceNavigation]);
  // The URL always names the current selection, so a refresh restores it.
  useEffect(()=>{
    const href=window.location.pathname+window.location.search;
    if(href!==navigation.href||navigation.context.proceed||!current||feedback||invalidSelection||checkoutHasResume(href)||href===exactHref)return;
    let active=true;
    queueMicrotask(()=>{if(active&&window.location.pathname+window.location.search===href)replaceNavigation(exactHref);});
    return()=>{active=false;};
  },[exactHref,current,feedback,invalidSelection,navigation,replaceNavigation]);
  // Returning from the account page continues straight to the account step.
  useEffect(()=>{
    if(!navigation.context.proceed||guestMode||feedback)return;
    const invalid=status==="ready"&&(!current||invalidSelection);
    const review=status==="ready"&&addressState==="ready"&&!!current;
    if(!invalid&&!review)return;
    let active=true;
    queueMicrotask(()=>{
      if(!active||!actionCurrent()||window.location.pathname+window.location.search!==navigation.href)return;
      const url=new URL(navigation.href,"https://checkout.invalid");
      url.searchParams.delete("continue");
      replaceNavigation(url.pathname+url.search);
      if(invalid){setInvalidSelection(true);setStep("choose");return;}
      setStep("account");
      if(addressDialogAvailable)setDialog("address");
    });return()=>{active=false;};
  },[navigation,guestMode,feedback,status,addressState,current,invalidSelection,addressDialogAvailable,replaceNavigation,actionCurrent]);
  // Adopt the saved draft named by the URL once the catalog can validate it.
  useEffect(()=>{
    if(guestMode||feedback||auth.status!=="authenticated"||accountSessionKey!==subject||status!=="ready"||!packages)return;
    const href=currentHref;
    if(!checkoutHasResume(href))return;
    const identity=JSON.stringify([subject,href,resumeVersion]);if(continuationRead.current===identity)return;
    let active=true;
    queueMicrotask(()=>{
      if(!active||!actionCurrent()||window.location.pathname+window.location.search!==href)return;
      continuationRead.current=identity;
      try{
        const saved=checkoutContinuationForRoute(window.sessionStorage,subject,href);
        if(!saved||saved.draft.kind!=="csa"){rejectResume();return;}
        if(!csaSelectionSummary(packages,saved.draft.selection)){
          clearCheckoutContinuation(window.sessionStorage,saved);clearResume();setInvalidSelection(true);setStep("choose");return;
        }
        continuation.current=saved;setContinuationReady(saved.id);setSelected(saved.draft.selection);
        changeVoucher(saved.draft.voucher);setTermsAcceptance(NO_TERMS);setStep("account");
      }catch{setResumeProblem(true);setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
    });return()=>{active=false;};
    // The exact route identity prevents repeated draft adoption.
  },[guestMode,feedback,auth.status,accountSessionKey,subject,status,packages,ui.locale,resumeVersion,currentHref,clearResume,changeVoucher,rejectResume,actionCurrent]);
  const editableDraft=current?JSON.stringify({kind:"csa",selection:current,voucher:voucher.code,stage:"account"} satisfies CsaContinuationDraft):"";
  useEffect(()=>{
    const saved=continuation.current;
    if(!saved||saved.id!==continuationReady||feedback||!editableDraft)return;
    const route=currentHref;let active=true;
    queueMicrotask(()=>{if(!active||!actionCurrent()||window.location.pathname+window.location.search!==route)return;
      try{
        const draft=JSON.parse(editableDraft) as CsaContinuationDraft,returnTo=csaPurchaseHref(ui.locale,draft.selection.packageId,initialPackagePage,draft.selection);
        if(updateCheckoutContinuation(window.sessionStorage,saved,draft,returnTo)){
          const href=checkoutResumeHref({...saved,returnTo});
          continuationRead.current=JSON.stringify([subject,href,resumeVersion]);
          replaceNavigation(href);
        }else rejectResume();
      }catch{setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
    });return()=>{active=false;};
  },[continuationReady,feedback,subject,editableDraft,ui.locale,initialPackagePage,resumeVersion,currentHref,rejectResume,replaceNavigation,actionCurrent]);

  // Sends the member to edit their account; the saved draft brings them back to this step.
  const openAccount=(core=false)=>{
    if(!canPurchase()||!current||busyRef.current||addressState!=="ready")return;
    try{
      const saved=saveCheckoutContinuation(window.sessionStorage,{owner:subject,returnTo:csaPurchaseHref(ui.locale,current.packageId,initialPackagePage,current),draft:{kind:"csa",selection:current,voucher:voucher.code,stage:"account"}},crypto.randomUUID());
      continuation.current=saved;setContinuationReady(saved.id);
      continuationRead.current=JSON.stringify([subject,checkoutResumeHref(saved),resumeVersion]);
      replaceNavigation(checkoutResumeHref(saved));
      window.location.assign(core?siteAccountHref(ui.locale,checkoutResumeHref(saved)):checkoutAddressHref(saved));
    }catch{setContinuationError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
  };
  const overlays=dialog==="auth"&&guestMode?<SignInRequiredDialog locale={ui.locale} returnTo={authReturnHref} returnRef={triggerRef} onClose={()=>setDialog(null)}/>
    :activeAddressDialog?<ShippingAddressRequiredDialog locale={ui.locale} returnRef={addressEditRef} onClose={()=>setDialog(null)} onEditAddress={()=>openAccount(false)}/>
    :openRequest.visible&&openRequest.request?.requestCode?<CsaOpenRequestDialog locale={ui.locale} requestCode={openRequest.request.requestCode} onClose={openRequest.dismiss}/>:null;
  const proceed=()=>{
    if(!current||invalidSelection||!voucher.ready||voucher.loading||feedback)return;
    if(guestMode){captureTrigger();setDialog("auth");return;}
    if(!canPurchase())return;
    if(openRequest.request){openRequest.reopen();return;}
    setStep("account");openAddressDialog();
  };
  const back=()=>{generation.current+=1;setError("");setStep(step==="account"?"choose":"account");};

  const showPackagesWhileChecking=rechecking&&step==="choose";
  if(feedback&&!showPackagesWhileChecking)return feedback;
  if(resumeProblem)return <DataState kind="error" title={continuationError||CHECKOUT_CONTINUATION_COPY[ui.locale].expired} action={{label:CHECKOUT_CONTINUATION_COPY[ui.locale].restart,onClick:()=>{
    if(!actionCurrent()||window.location.pathname+window.location.search!==currentHref)return;
    clearRejectedResume();setResumeProblem(false);setContinuationError("");
  }}}/>;
  if(status==="loading")return <Section title={L("csa.selectionTitle")} className="benefit-section csa-account-package-selection"><DataState kind="loading" title={L("state.loadingTitle")} description={L("csa.selectionLoading")}/></Section>;
  if(status==="error")return <Section title={L("csa.selectionTitle")} className="benefit-section csa-account-package-selection"><DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={{label:L("common.retry"),onClick:retry}}/></Section>;
  if(!packages?.length)return <Section title={L("csa.selectionTitle")} className="benefit-section csa-account-package-selection"><DataState title={L("csa.noPackagesAvailable")} description={L("csa.noPackagesAvailableDesc")} icon="leaf"/></Section>;

  const discounts=<DiscountCodeField id="csaDiscountCode" locale={ui.locale} value={guestMode||feedback?"":voucher.code} disabled={guestMode||!!feedback} loading={!feedback&&voucher.loading} applyDisabled={!current} error={feedback?undefined:voucher.error} signInHref={guestMode?siteAuthHref("login",ui.locale,exactHref):undefined} onChange={voucher.change} onClear={voucher.clear} onApply={()=>void voucher.apply()}/>;
  if(step==="account")return <><AccountCsaAccountStep locale={ui.locale} profile={data.profile} address={address} addressLoading={addressState!=="ready"&&addressState!=="error"} addressError={addressState==="error"} addressEditRef={addressEditRef} onRetryAddress={()=>void refreshResource("address")} onEditAddress={openAddressDialog} onEditProfile={()=>openAccount(true)} discounts={continuationReady&&voucher.code?discounts:undefined} canContinue={voucher.ready&&!voucher.loading} error={continuationError||(error?L(csaPurchaseErrorKey(error)):"")} onBack={back} onContinue={()=>{
    if(canPurchase()&&addressState==="ready"&&csaAccountReview(address).complete)setStep("terms");
  }}/>{overlays}</>;

  if(step==="terms"){
    const document=terms.document;
    const updateAcceptance=(update:(keys:string[])=>string[],submitted=termsSubmitted)=>{if(!document)return;setTermsAcceptance({documentKey:csaTermsAcceptanceKey(document),keys:update(acceptedTerms),submitted});};
    const toggle=(id:string,checked:boolean)=>{setError("");updateAcceptance(keys=>checked?[...new Set([...keys,id])]:keys.filter(item=>item!==id));};
    const createRequest=async()=>{
      if(!canPurchase()||busyRef.current||!current||!document)return;
      updateAcceptance(keys=>keys,true);
      setError("");
      if(!termsAccepted)return;
      if(addressState!=="ready"||!csaAccountReview(address).complete){setStep("account");return;}
      if(!voucher.ready||voucher.loading){setStep("choose");return;}
      const request=generation.current;
      busyRef.current=true;setBusy(true);
      try{
        const created=await createCsaPurchaseRequest({...current,locale:ui.locale,termsVersion:document.version,termsHash:document.hash,...(voucher.applied?{couponCode:voucher.applied.coupon.code}:{})});
        if(!mounted.current||request!==generation.current)return;
        clearDraft();
        // The request, its bank details and its voucher now live on the account.
        window.location.assign(csaRequestHref(created.requestCode,ui.locale));
      }catch(value){
        if(!mounted.current||request!==generation.current)return;
        const code=value instanceof AccountApiError?value.code:value instanceof Error?value.message:"request_failed";
        if(code.startsWith("coupon_")){voucher.invalidate(couponErrorMessage(code,ui.locale,"csa"));setStep("choose");return;}
        if(code==="csa_purchase_request_open_exists"){openRequest.reopen();return;}
        setError(code);
        if(code==="csa_purchase_auth_account_incomplete"){setStep("account");void refreshResource("address");}
        if(code==="csa_purchase_terms_changed"){setTermsAcceptance(NO_TERMS);terms.retry();}
      }finally{
        if(mounted.current&&request===generation.current){busyRef.current=false;setBusy(false);}
      }
    };
    return <><AccountCsaTermsStep locale={ui.locale} status={terms.status} document={document} acceptedTerms={acceptedTerms} submitted={termsSubmitted} busy={busy} error={error} onToggle={toggle} onToggleAll={checked=>{setError("");updateAcceptance(()=>checked&&document?document.content.sections.map(section=>section.key):[]);}} onBack={back} onRetry={terms.retry} onCreatePayment={()=>void createRequest()}/>{overlays}</>;
  }
  return <><CsaPurchaseSteps locale={ui.locale} current="choose"/><AccountCsaPackageSelectionView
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
      :!guestMode&&!feedback&&navigation.context.proceed&&addressState==="error"
        ?<DataState kind="error" title={L("state.failedTitle")} description={L("state.failedDesc")} action={{label:L("common.retry"),onClick:()=>void refreshResource("address")}}/>
        :undefined}
    onContinue={feedback?undefined:proceed}
  />{overlays}</>;
}

export function AccountCsaAccountStep({locale,profile,address,addressLoading=false,addressError=false,addressEditRef,onRetryAddress,onEditAddress,onEditProfile,discounts,canContinue=true,error,onBack,onContinue}:{locale:Locale;profile:Pick<Profile,"email"|"name"|"phone">;address?:Address;addressLoading?:boolean;addressError?:boolean;addressEditRef?:RefObject<HTMLButtonElement|null>;onRetryAddress?:()=>void;onEditAddress:()=>void;onEditProfile:()=>void;discounts?:ReactNode;canContinue?:boolean;error?:string;onBack:()=>void;onContinue:()=>void}){
  const L=(key:string)=>copyText(locale,key),review=csaAccountReview(address);
  const missingContact=address?(!address.phone.trim()?"phone":!address.name.trim()?"name":null):!profile.phone.trim()?"phone":!profile.name.trim()?"name":null;
  return <div className="benefits-page csa-account-package-selection">
    <CsaPurchaseSteps locale={locale} current="account"/>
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
  if(status==="loading")return <div className="benefits-page csa-account-package-selection"><CsaPurchaseSteps locale={locale} current="terms"/><Section title={L("csa.termsTitle")} className="benefit-section csa-purchase-step"><DataState kind="loading" title={L("state.loadingTitle")} description={L("csa.termsDescription")}/><div className="csa-purchase-actions"><Button variant="outline" onClick={onBack}><Icon name="back" size={16}/>{L("csa.back")}</Button></div></Section></div>;
  if(status==="error"||!document)return <div className="benefits-page csa-account-package-selection"><CsaPurchaseSteps locale={locale} current="terms"/><Section title={L("csa.termsTitle")} className="benefit-section csa-purchase-step"><DataState kind="error" title={L("csa.termsUnavailableTitle")} description={L("csa.termsUnavailableDesc")} action={{label:L("common.retry"),onClick:onRetry}}/><div className="csa-purchase-actions"><Button variant="outline" onClick={onBack}><Icon name="back" size={16}/>{L("csa.back")}</Button></div></Section></div>;
  const ids=sections.map(section=>`csa-term-${section.key}`);
  return <div className="benefits-page csa-account-package-selection"><CsaPurchaseSteps locale={locale} current="terms"/><Section title={document.content.title} description={L("csa.termsDescription")} className="benefit-section csa-purchase-step"><div className="csa-terms-list" role="group" aria-describedby={submitted&&!accepted?"csa-terms-error":undefined}>{sections.map(section=>{const id=`csa-term-${section.key}`,checked=acceptedTerms.includes(section.key);return <label className="csa-term-item" htmlFor={id} key={section.key}><input id={id} name="csa_program_term" type="checkbox" checked={checked} disabled={busy} aria-invalid={submitted&&!checked} onChange={event=>onToggle(section.key,event.target.checked)}/><span className="csa-term-copy">{section.heading&&<strong>{section.heading}</strong>}{section.paragraphs.map((paragraph,index)=><span key={index}>{paragraph}</span>)}</span></label>;})}<label className="csa-term-item csa-terms-all" htmlFor="csa-terms-all"><input id="csa-terms-all" type="checkbox" checked={accepted} disabled={busy} aria-controls={ids.join(" ")} onChange={event=>onToggleAll(event.target.checked)}/><strong>{L("csa.termsCheckAll")}</strong></label></div>{submitted&&!accepted&&<p className="help-error" id="csa-terms-error" role="alert">{L("csa.termsRequired")}</p>}{error&&<p className="help-error" role="alert">{L(csaPurchaseErrorKey(error))}</p>}<div className="csa-purchase-actions"><Button variant="outline" disabled={busy} onClick={onBack}><Icon name="back" size={16}/>{L("csa.back")}</Button><Button loading={busy} disabled={!accepted} onClick={onCreatePayment}>{L("csa.createPayment")}</Button></div></Section></div>;
}


function csaPurchaseErrorKey(code:string):string{
  if(code==="csa_purchase_auth_account_incomplete")return "csa.profileIncomplete";
  if(code==="csa_purchase_payment_unavailable")return "csa.paymentUnavailable";
  if(code==="csa_purchase_request_open_exists")return "csa.duplicateRequest";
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

