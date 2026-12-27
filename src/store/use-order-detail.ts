"use client";

import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from "react";
import {resolveAdministrativeAddressNames} from "@/account/administrative-units-service";
import type {Locale} from "@/types";
import {ORDER_DETAIL_REFRESH_INTERVAL,OrderDetailController,canSubmitOrder,orderDetailActions} from "./order-detail-controller";
import type {OrderAccessAdapter,OrderMutation} from "./store-order-access";
import type {StoreOrder} from "./store-order-model";
import type {StoreOrderAddressNames} from "./store-order-presentation";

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
 const polling=active&&(order.status!=="completed"&&order.status!=="cancelled"&&order.status!=="returned");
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

 const [address,setAddress]=useState<{identity:string;revision:unknown;key:string;names:StoreOrderAddressNames|null}|null>(null);
 if(address&&(address.identity!==identity||address.revision!==revision||retired||resource?.status==="upgrade"))setAddress(null);
 const province=order?.shippingAddress.provinceCode,ward=order?.shippingAddress.wardCode;
 const addressKey=JSON.stringify([locale,province,ward]);
 useEffect(()=>{
  if(province===undefined||ward===undefined)return;
  let active=true;
  const accept=(names:StoreOrderAddressNames|null)=>{
   if(active)setAddress({identity,revision,key:addressKey,names});
  };
  void resolveAdministrativeAddressNames(province,ward,locale).then(accept,()=>accept(null));
  return ()=>{active=false};
 },[identity,revision,addressKey,province,ward,locale]);

 const addressStarted=address?.identity===identity&&address.revision===revision;
 const addressNames=order&&addressStarted&&address.key===addressKey?address.names:null;
 const initialLoading=verification==="checking"||!current||
  resource?.status==="loading"||!!snapshot&&!snapshot.supplied&&!addressStarted;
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
  submit:(action:OrderMutation)=>controller.canView(detail.scope)?controller.submit(detail.scope,action):Promise.resolve(false),
 };
}
