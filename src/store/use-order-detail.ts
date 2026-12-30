"use client";

import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from "react";
import {resolveAdministrativeAddressNames,type AddressNames} from "@/account/administrative-units-service";
import type {Locale} from "@/types";
import {ORDER_DETAIL_REFRESH_INTERVAL,OrderDetailController,canSubmitOrder,orderDetailActions} from "./order-detail-controller";
import type {OrderAccessAdapter,OrderMutation} from "./store-order-access";
import type {StoreOrder} from "./store-order-model";

/** `names` is null when they could not be read. */
type ResolvedAddress={identity:string;revision:unknown;key:string;names:AddressNames|null};

/** Keeps what is known of an open order, such as an unanswered cancel, while its page is off screen. */
export type OrderDetailMemory={open:(create:()=>OrderDetailController)=>OrderDetailController};
export function newOrderDetailMemory():OrderDetailMemory{
 let controller:OrderDetailController|null=null;
 return {open:create=>controller??=create()};
}

export function useOrderDetail(
 access:OrderAccessAdapter,
 locale:Locale,
 initialOrder?:StoreOrder,
 onInitialOrderConsumed?:()=>void,
 onRetired?:()=>void,
 memory?:OrderDetailMemory,
){
 const {identity,revision,verification,orderId,mode,read,mutate,capabilities,isCurrent:accessIsCurrent}=access;
 const [controller]=useState(()=>{
  const create=()=>new OrderDetailController(access,initialOrder);
  return memory?memory.open(create):create();
 });
 const detail=useSyncExternalStore(controller.subscribe,controller.getSnapshot,controller.getSnapshot);
 const current=verification==="ready"&&detail.scope.identity===identity&&detail.scope.revision===revision&&accessIsCurrent?.()!==false;
 const resource=current?detail.resource:null;
 const snapshot=resource?.snapshot;
 const order=snapshot?.order;
 const retired=resource?.status==="retired";
 const consumed=useRef(false);

 useLayoutEffect(()=>controller.connect({identity,revision,verification,orderId,mode,read,mutate,capabilities,isCurrent:accessIsCurrent}),
  [controller,identity,revision,verification,orderId,mode,read,mutate,capabilities,accessIsCurrent]);

 useEffect(()=>{
  if(snapshot?.supplied&&onInitialOrderConsumed&&!consumed.current){
   consumed.current=true;
   onInitialOrderConsumed();
  }
 },[snapshot?.supplied,onInitialOrderConsumed]);
 useEffect(()=>{
  if(retired)onRetired?.();
 },[retired,onRetired]);

 const active=!!order;
 // A finished order changes no more, unless a return waits for the shop.
 const polling=active&&(order.returnRequest?.status==="pending"||(order.status!=="completed"&&order.status!=="cancelled"&&order.status!=="returned"));
 useEffect(()=>{
  if(!active)return;
  const refresh=()=>{
   if(document.visibilityState!=="hidden")void controller.refresh({identity,revision});
  };
  const timer=polling?window.setInterval(refresh,ORDER_DETAIL_REFRESH_INTERVAL):null;
  const restore=(event:PageTransitionEvent)=>{if(event.persisted)refresh()};
  window.addEventListener("focus",refresh);
  if(mode==="share")window.addEventListener("pageshow",restore);
  return ()=>{
   if(timer!==null)window.clearInterval(timer);
   window.removeEventListener("focus",refresh);
   if(mode==="share")window.removeEventListener("pageshow",restore);
  };
 },[active,polling,controller,identity,revision,mode]);

 const [address,setAddress]=useState<ResolvedAddress|null>(null);
 const ownAddress=address?.identity===identity&&address.revision===revision?address:null;
 if(address&&(!ownAddress||retired||resource?.status==="upgrade"))setAddress(null);
 const province=order?.shippingAddress.provinceCode,ward=order?.shippingAddress.wardCode;
 const addressKey=JSON.stringify([locale,province,ward]);
 const addressNames=ownAddress?.key===addressKey?ownAddress.names:null;
 const named=addressNames!==null;
 // Until the names are read, each read of the order asks for them again. An unknown unit is an answer.
 useEffect(()=>{
  if(named||province===undefined||ward===undefined)return;
  let active=true;
  const accept=(names:AddressNames|null)=>{
   if(active)setAddress({identity,revision,key:addressKey,names});
  };
  void resolveAdministrativeAddressNames(province,ward,locale).then(accept,()=>accept(null));
  return ()=>{active=false};
 },[identity,revision,addressKey,province,ward,locale,order,named]);

 const initialLoading=verification==="checking"||!current||
  resource?.status==="loading"||!!snapshot&&!snapshot.supplied&&!ownAddress;
 return {
  order,
  actions:order?orderDetailActions(order,capabilities):null,
  addressNames,
  initialLoading,
  status:resource?.status,
  blocking:resource?.status==="refreshing"&&resource.blocking,
  mutation:current?detail.mutation:null,
  canMutate:canSubmitOrder(resource),
  canReselect:current&&capabilities.manageCsa&&detail.timing.canReselect,
  isViewCurrent:()=>controller.canView(detail.scope),
  retry:()=>controller.retry(detail.scope),
  reconcile:()=>controller.reconcile(detail.scope),
  submit:(action:OrderMutation)=>controller.canView(detail.scope)?controller.submit(detail.scope,action):Promise.resolve(false),
 };
}
