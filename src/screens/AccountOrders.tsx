"use client";
import {ORDER_DETAIL_COPY} from "@/data/order-copy";
import {STORE_COPY} from "@/data/store-copy";
import {accountTabHref} from "@/lib/account-navigation";
import {isStoreContractUpgrade,STORE_CONTRACT_UPGRADE_REQUIRED} from "@/store/store-contract";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {Button,DataState,FormInput} from "@/components/UI";
import {StoreSection} from "@/components/store/StorePrimitives";
import {useNFV} from "@/state/NFVContext";
import {currentLookupStoreOrder,lookupStoreOrder} from "@/store/store-order-service";
import type {StoreOrder} from "@/store/store-order-model";
import {StoreOrderDetail} from "@/screens/store/StoreOrderDetail";
import {normalizeEditablePhone,type EditablePhone} from "@/lib/phone-number";
import {PhoneInput} from "@/components/PhoneInput";
import {AccountApiError} from "@/account/account-api";

const C={vi:{failed:"Không thể tải đơn hàng",lookup:"Tra cứu đơn hàng",lookupIntro:"Dùng số điện thoại khi đặt hàng. Bạn không cần đăng nhập.",reference:"Mã đơn hàng",phone:"Số điện thoại",find:"Tra cứu",notFound:"Không tìm thấy đơn hàng với thông tin này.",limited:"Bạn đã thử quá nhiều lần. Vui lòng chờ rồi thử lại.",session:"Phiên tra cứu đã hết hạn. Hãy nhập lại mã đơn và số điện thoại."},en:{failed:"Orders could not be loaded",lookup:"Order lookup",lookupIntro:"Use the phone number from checkout. No sign-in needed.",reference:"Order code",phone:"Phone number",find:"Look up",notFound:"No order was found with this information.",limited:"Too many attempts. Wait before trying again.",session:"The lookup session expired. Enter the order code and phone number again."}};

type LookupEntry={entryId:number;orderId:string;initialOrder?:StoreOrder};

function focusLookupTarget(node:HTMLElement){
 node.focus({preventScroll:true});
 node.scrollIntoView({block:"nearest",inline:"nearest"});
}

/** Brings back the order looked up last; with `restores`, only when it is that one. */
export function GuestOrderLookup({restores=null,children}:{restores?:string|null;children?:ReactNode}={}){
 const {ui}=useNFV(),copy=C[ui.locale];
 const [reference,setReference]=useState(""),[phone,setPhone]=useState<EditablePhone>({value:"",entry:"ready"});
 const [entry,setEntry]=useState<LookupEntry|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const normalizedPhone=normalizeEditablePhone(phone,"historical-lookup");
 const sequence=useRef(0),submitting=useRef(false),restoration=useRef<AbortController|null>(null);
 const formShell=useRef<HTMLDivElement>(null);
 const nextFocus=useRef<"detail"|"form"|"retired"|null>(null);
 useEffect(()=>{
  const request=++sequence.current,controller=new AbortController();
  restoration.current=controller;
  void currentLookupStoreOrder(controller.signal).then(value=>{
   if(request!==sequence.current||!value||restores&&value.id.toLowerCase()!==restores.toLowerCase())return;
   const shell=formShell.current;
   if(shell?.contains(shell.ownerDocument.activeElement))nextFocus.current="detail";
   setEntry({entryId:request,orderId:value.id,initialOrder:value});
  }).catch(reason=>{
   if(request===sequence.current&&isStoreContractUpgrade(reason))setError(STORE_CONTRACT_UPGRADE_REQUIRED);
  }).finally(()=>{if(restoration.current===controller)restoration.current=null});
  return()=>{sequence.current+=1;controller.abort()};
 },[restores]);
 const submit=async(event:React.FormEvent)=>{
  event.preventDefault();if(!reference.trim()||!normalizedPhone||submitting.current)return;
  const request=++sequence.current;submitting.current=true;setBusy(true);setError("");setEntry(null);
  restoration.current?.abort();
  try{
   const value=await lookupStoreOrder(reference.trim().toUpperCase(),normalizedPhone);
   if(request===sequence.current){
    nextFocus.current="detail";
    setEntry({entryId:request,orderId:value.id,initialOrder:value});
   }
  }catch(reason){
   if(request===sequence.current)setError(isStoreContractUpgrade(reason)?STORE_CONTRACT_UPGRADE_REQUIRED:reason instanceof AccountApiError&&reason.status===429?copy.limited:reason instanceof AccountApiError&&reason.status===404?copy.notFound:copy.failed);
  }
  finally{if(request===sequence.current){submitting.current=false;setBusy(false)}}
 };
 if(entry){
  const {entryId,orderId,initialOrder}=entry;
  const leave=(retired:boolean,restoreFocus:boolean)=>{
   if(sequence.current!==entryId)return;
   nextFocus.current=restoreFocus?(retired?"retired":"form"):null;
   sequence.current+=1;setEntry(null);
   if(retired)setError(copy.session);
  };
  return <StoreOrderDetail key={entryId} access={{mode:"lookup",orderId,entryId}} locale={ui.locale}
   initialOrder={initialOrder} onInitialOrderConsumed={()=>setEntry(current=>current?.entryId===entryId&&current.initialOrder?{entryId,orderId}:current)}
   onRetired={ownedFocus=>leave(true,ownedFocus)}
   back={{label:ORDER_DETAIL_COPY[ui.locale].lookUpAnother,href:accountTabHref(ui.locale,null),onClick:event=>{event.preventDefault();leave(false,true)}}}
   headingRef={node=>{
    if(!node||nextFocus.current!=="detail")return;
    nextFocus.current=null;
    focusLookupTarget(node);
   }}/>;
 }
 // Still in the old UI. `main-content` sets the size of the text inside the old type, so it needs its own element.
 return <div className="nfv-legacy-type"><div className="main-content"><div className="container guest-account" ref={formShell}>
  <div className="guest-account-panel">
   {children}
   <StoreSection title={copy.lookup} className="store-commerce account-order-lookup">
    <p>{copy.lookupIntro}</p>
    <form className="form-grid" onSubmit={submit} ref={node=>{
     const focus=nextFocus.current;
     if(!node||(focus!=="form"&&focus!=="retired"))return;
     nextFocus.current=null;
     if(focus==="retired"&&(node.ownerDocument.activeElement!==node.ownerDocument.body||node.closest("[inert]")))return;
     const input=node.querySelector<HTMLInputElement>("#guestOrderReference");
     if(input)focusLookupTarget(input);
    }}>
     <div><label className="label" htmlFor="guestOrderReference">{copy.reference}</label><FormInput id="guestOrderReference" required maxLength={24} autoComplete="off" value={reference} disabled={busy} onChange={event=>setReference(event.target.value.toUpperCase())}/></div>
     <div><label className="label" htmlFor="guestOrderPhone">{copy.phone}</label><PhoneInput id="guestOrderPhone" locale={ui.locale} mode="historical-lookup" state={phone} onChange={setPhone} disabled={busy} required/></div>
     <div className="wide"><Button type="submit" loading={busy} disabled={busy||!reference.trim()||!normalizedPhone}>{copy.find}</Button></div>
    </form>
    {error===STORE_CONTRACT_UPGRADE_REQUIRED?<DataState compact kind="error" title={STORE_COPY[ui.locale].contractUpgrade} action={{label:STORE_COPY[ui.locale].reload,onClick:()=>window.location.reload()}}/>:error&&<p className="help-error" role="alert">{error}</p>}
   </StoreSection>
  </div>
 </div></div></div>;
}
