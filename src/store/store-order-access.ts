"use client";

import {useCallback,useState} from "react";
import {AccountApiError} from "@/account/account-api";
import {useAuth} from "@/auth/AuthProvider";
import {isUnauthorized} from "@/auth/auth-service";
import {capturePageSession} from "@/auth/public-session-context";
import type {StoreOrder} from "@/store/store-order-model";
import {cancelStoreOrder,currentLookupStoreOrder,getStoreOrder,reportStoreTransfer,requestStoreRefund} from "@/store/store-order-service";
import {useStoreSession} from "@/store/use-store-session";

export type OrderAccess=
 | {mode:"owner";orderId:string}
 | {mode:"lookup";orderId:string;entryId:number};

export type OrderMutation="report"|"cancel"|"cancelRefund"|"requestRefund";

export type OrderAccessCapabilities={
 viewPayment:boolean;
 report:boolean;
 cancel:boolean;
 cancelRefund:boolean;
 requestRefund:boolean;
 buyAgain:boolean;
 manageCsa:boolean;
};

export type OrderAccessAdapter={
 mode:OrderAccess["mode"];
 orderId:string;
 identity:string;
 revision:unknown;
 verification:"ready"|"checking"|"error";
 verificationError:string;
 refreshVerification:()=>Promise<void>;
 capabilities:OrderAccessCapabilities;
 read:(signal:AbortSignal,isCurrent:()=>boolean)=>Promise<StoreOrder>;
 mutate?:(action:OrderMutation,key:string,isCurrent:()=>boolean)=>Promise<StoreOrder>;
};

const lookupCapabilities:OrderAccessCapabilities={
 viewPayment:false,report:false,cancel:false,cancelRefund:false,requestRefund:false,buyAgain:false,manageCsa:false,
};
const guestCapabilities:OrderAccessCapabilities={
 viewPayment:true,report:true,cancel:true,cancelRefund:true,requestRefund:true,buyAgain:false,manageCsa:false,
};
const accountCapabilities:OrderAccessCapabilities={...guestCapabilities,buyAgain:true,manageCsa:true};
const noVerification=async()=>{};

export function isOrderAccessLost(reason:unknown):boolean{
 if(isUnauthorized(reason))return true;
 if(!(reason instanceof AccountApiError))return false;
 const {code,status}=reason;
 return code==="session_changed"||
  status===404&&(code==="store_order_not_found"||code==="lookup_session_changed")||
  status===403&&(code==="insufficient_scope"||code==="permission_denied");
}

export function useOrderAccess(access:OrderAccess):OrderAccessAdapter{
 const {mode,orderId}=access;
 const auth=useAuth(),storeRequest=useStoreSession();
 const isOwner=mode==="owner";
 const status=isOwner?auth.status:null;
 const page=isOwner?capturePageSession():null;
 const subject=status==="authenticated"?auth.session?.subject??null:null;
 const checking=status==="checking",unverified=checking||status==="error";
 const verified=status==="authenticated"||status==="guest";
 const verifiedCredential=verified?JSON.stringify([status,subject,auth.session?.binding??page?.binding,page?.epoch]):null;
 const [confirmed,setConfirmed]=useState<{credential:string;subject:string|null}|null>(null);

 // Verification clears the auth snapshot until it settles. Keep its credential
 // scope for unresolved intents, and adopt a replacement only after verification.
 if(verifiedCredential!==null&&confirmed?.credential!==verifiedCredential){
  setConfirmed({credential:verifiedCredential,subject});
 }else if(status==="expired"&&confirmed){
  setConfirmed(null);
 }
 const stillConfirmingOwner=unverified&&confirmed&&
  (auth.lastConfirmedSubject===undefined||auth.lastConfirmedSubject===confirmed.subject);
 const credential=verifiedCredential??(stillConfirmingOwner?confirmed.credential:JSON.stringify([status,auth.lastConfirmedSubject,page?.binding,page?.epoch]));

 const read=useCallback<OrderAccessAdapter["read"]>(async(signal,isCurrent)=>{
  if(mode==="lookup"){
   const order=await currentLookupStoreOrder(signal);
   if(order.id.toLowerCase()!==orderId.toLowerCase())throw new AccountApiError("lookup_session_changed",404);
   return order;
  }
  const requestIsCurrent=()=>!signal.aborted&&isCurrent();
  return storeRequest(()=>getStoreOrder(orderId,signal,requestIsCurrent),undefined,requestIsCurrent);
 },[mode,orderId,storeRequest]);

 const mutate=useCallback<NonNullable<OrderAccessAdapter["mutate"]>>((action,key,isCurrent)=>storeRequest(()=>{
  switch(action){
   case "report":return reportStoreTransfer(orderId,isCurrent);
   case "cancel":return cancelStoreOrder(orderId,key,false,isCurrent);
   case "cancelRefund":return cancelStoreOrder(orderId,key,true,isCurrent);
   case "requestRefund":return requestStoreRefund(orderId,key,isCurrent);
  }
 },undefined,isCurrent),[orderId,storeRequest]);

 if(access.mode==="lookup")return {
  mode,orderId,identity:JSON.stringify([mode,orderId,access.entryId]),revision:null,
  verification:"ready",verificationError:"",refreshVerification:noVerification,capabilities:lookupCapabilities,read,
 };

 return {
  mode,orderId,identity:JSON.stringify([mode,orderId,credential]),revision:auth.session,
  verification:checking?"checking":verified?"ready":"error",verificationError:auth.error,refreshVerification:auth.refresh,
  capabilities:status==="authenticated"?accountCapabilities:guestCapabilities,read,mutate,
 };
}
