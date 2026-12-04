import {csaDeliveryStart} from "../account/csa-rounds-model";
import {isStoreDeliveryDate} from "./store-delivery";
import type {StoreOrder} from "./store-order-model";
import {storeOrderHasDeadline} from "./store-order-presentation";

const timestampPattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

export type OrderDeadline={key:string;at:number};

export function orderClock():number {
  return performance.now();
}

function serverTimestamp(value:string|null):number {
  return typeof value==="string"&&timestampPattern.test(value)&&isStoreDeliveryDate(value.slice(0,10))
    ? Date.parse(value)
    : NaN;
}

function toMonotonicDeadline(deadline:number,serverTime:string,receivedAt:number):number {
  return receivedAt+(deadline-serverTimestamp(serverTime));
}

export function orderDeadline(order:StoreOrder,receivedAt:number):OrderDeadline|null {
  if(!storeOrderHasDeadline(order))return null;
  const key=`${order.id}:${order.status}:${order.expiresAt}`;
  const at=toMonotonicDeadline(serverTimestamp(order.expiresAt),order.serverTime,receivedAt);
  return {key,at:Number.isFinite(at)?at:Number.NEGATIVE_INFINITY};
}

export function orderReselectionDeadline(order:StoreOrder,receivedAt:number):OrderDeadline|null {
  const {csa,status}=order;
  if(!csa||status==="cancelled"||status==="delivered"||csa.round.status==="cancelled"||csa.selection.state!=="reselecting")return null;

  const deadline=Math.min(serverTimestamp(csa.selection.reopenUntil),csaDeliveryStart(csa.round.deliveryDate));
  const at=toMonotonicDeadline(deadline,order.serverTime,receivedAt);
  const key=JSON.stringify([csa.round.id,csa.selection.id,csa.selection.reopenUntil,csa.round.deliveryDate]);
  return Number.isFinite(at)?{key,at}:null;
}

export function formatOrderCountdown(ms:number):string {
  const hours=Math.floor(ms/3600000);
  const minutes=Math.floor(ms%3600000/60000);
  const seconds=Math.floor(ms%60000/1000);
  return [hours,minutes,seconds].map(value=>String(value).padStart(2,"0")).join(":");
}
