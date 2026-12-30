import {parseStoreDeliveryCalendar} from "./store-delivery.ts";
import {parseStoreProductDetail,type StoreProductDetail} from "./store-model";
import {csaUnits} from "../lib/csa-units.ts";
import {AccountApiError,publicJson} from "../account/account-api.ts";
import {storeOrderTarget} from "./order-bff.ts";
import {isStoreOrderShareToken} from "./store-order-share-token.ts";
import type {Locale} from "@/types";
import {parseStoreOrder,parseStoreCheckoutQuote,storeOrderUuid,type StoreCheckoutQuote,type StoreOrder,type StoreOrderStatus} from "./store-order-model";
import type {StoreCheckoutPayload} from "./checkout-intent";
import type {StoreQuotaAvailability} from "./store-quote";

import {STORE_COMMERCE_VERSION,storeCommerceHeaders,type StoreCommerceVersion,type StoreSaleConfigurationVersion} from "./store-contract";
import {storeQuantityCap} from "./store-limits";
import {isStoreSaleMode,storePriceBasis,type StoreSaleMode} from "./store-quantity";

type R=Record<string,unknown>;
type OrderRequestInit=RequestInit&{isCurrent?:()=>boolean};
const invalid=()=>new AccountApiError("invalid_response",502);
function record(value:unknown):R{
 if(!value||typeof value!=="object"||Array.isArray(value))throw invalid();
 return value as R;
}

function api(path:string,init?:OrderRequestInit,version:StoreCommerceVersion=1,saleConfigurationVersion?:StoreSaleConfigurationVersion){
 const target=storeOrderTarget(path.split("?",1)[0].split("/"),init?.method==="POST"?"POST":"GET");
 const {isCurrent,...options}=init??{};
 const request=version===2||saleConfigurationVersion!==undefined?{...options,headers:storeCommerceHeaders(version,saleConfigurationVersion)}:options;
 return publicJson(`/api/store-orders/${path}`,request,!!target&&target.session!=="none",isCurrent,target?.share?"share-bearer":undefined);
}

function validate<T>(read:()=>T):T{
 try{return read();}catch{throw invalid();}
}

async function orderResponse(path:string,init?:OrderRequestInit,expectedId?:string,version:StoreCommerceVersion=STORE_COMMERCE_VERSION,saleConfigurationVersion?:StoreSaleConfigurationVersion){
 const {data}=await api(path,init,version,saleConfigurationVersion);
 return validate(()=>{
   const order=parseStoreOrder(data,version);
   if(expectedId!==undefined&&order.id!==expectedId.toLowerCase())throw invalid();
   return order;
 });
}

const orderPath=(id:string)=>`orders/${encodeURIComponent(id.toLowerCase())}`;
const post=(body:unknown,isCurrent?:()=>boolean):OrderRequestInit=>({method:"POST",body:JSON.stringify(body),isCurrent});

// A replayed checkout can return an order Admin has since confirmed, trimmed or moved,
// so compare what was ordered. Core already matched the key to this exact request.
export async function createStoreCheckout(body:StoreCheckoutPayload,version:StoreCommerceVersion=1,saleConfigurationVersion?:StoreSaleConfigurationVersion){
 const order=await orderResponse("checkout",post(body),undefined,version,saleConfigurationVersion);
 const lines=new Map(body.lines.map(line=>[line.product_id.toLowerCase(),line]));
 if(order.locale!==body.locale||order.shippingFeeVnd!==body.expected_shipping_fee_vnd||order.orderedTotalVnd!==body.expected_total_vnd||order.couponCode!==(body.coupon_code??null)||
    // The store may have given some back since, never taken more.
    order.coinsUsed>(body.expected_coins_used??0)||
    order.lines.length!==lines.size||
    order.lines.some(line=>{
      const expected=lines.get(line.productId);
      return !expected||(line.saleMode??"unit")!==(expected.sale_mode??"unit")||
        (line.priceBasisQuantity??1)!==storePriceBasis(expected.sale_mode??"unit")||line.orderedQuantity!==expected.quantity||line.unitPriceVnd!==expected.expected_unit_price_vnd||line.orderedQuotaQuantity!==expected.expected_quota_quantity;
    }))throw invalid();
 return order;
}
export function getStoreOrder(id:string,signal?:AbortSignal,isCurrent?:()=>boolean){return orderResponse(orderPath(id),{signal,isCurrent},id);}
export function cancelStoreOrder(id:string,idempotencyKey:string,isCurrent?:()=>boolean){
 return orderResponse(`${orderPath(id)}/cancel`,post({idempotency_key:idempotencyKey},isCurrent),id);
}
/** `quantity` in units, or grams for a weighed product. */
type StoreReturnLine={lineId:string;quantity:number};
export function requestStoreReturn(id:string,input:{idempotencyKey:string;lines:StoreReturnLine[];reason:string;images:Blob[]},isCurrent?:()=>boolean){
 const body=new FormData();
 body.set("idempotency_key",input.idempotencyKey);
 body.set("lines",JSON.stringify(input.lines.map(({lineId,quantity})=>({line_id:lineId,quantity}))));
 body.set("reason",input.reason);
 for(const image of input.images)body.append("images",image);
 return orderResponse(`user-orders/${encodeURIComponent(id.toLowerCase())}/return-request`,{method:"POST",body,isCurrent},id);
}
export async function lookupStoreOrder(referenceCode:string,phoneNumber:string){
 const order=await orderResponse("lookup",post({reference_code:referenceCode,phone_number:phoneNumber}));
 if(order.referenceCode.toUpperCase()!==referenceCode.trim().toUpperCase())throw invalid();
 return order;
}
export function cancelLookedUpStoreOrder(idempotencyKey:string,isCurrent?:()=>boolean){
 return orderResponse("lookup/cancel",post({idempotency_key:idempotencyKey},isCurrent));
}
export function currentLookupStoreOrder(signal?:AbortSignal){return orderResponse("lookup/current",{signal});}
export async function lookupSharedStoreOrder(token:string,signal?:AbortSignal){
 if(!isStoreOrderShareToken(token))throw new AccountApiError("invalid_request",400);
 return orderResponse("share/lookup",{...post({share_token:token}),signal});
}
export async function getStoreOrders(input:{page:number;status?:StoreOrderStatus},signal?:AbortSignal){
 const pageSize=20;
 const query=new URLSearchParams({page:String(input.page),page_size:String(pageSize)});
 if(input.status)query.set("status",input.status);
 const payload=await api(`user-orders?${query}`,{signal},STORE_COMMERCE_VERSION),meta=record(payload.meta),total=meta.total;
 if(!Array.isArray(payload.data)||payload.data.length>pageSize||meta.page!==input.page||meta.page_size!==pageSize||
    typeof total!=="number"||!Number.isSafeInteger(total)||total<0)throw invalid();
 const rows=payload.data;
 const items=validate(()=>rows.map(row=>parseStoreOrder(row,STORE_COMMERCE_VERSION)));
 if(new Set(items.map(order=>order.id)).size!==items.length)throw invalid();
 return {items,meta:{page:input.page,pageSize,total}};
}
export function getUserStoreOrder(id:string,signal?:AbortSignal){
 return orderResponse(`user-orders/${encodeURIComponent(id.toLowerCase())}`,{signal},id);
}
export async function getStoreQuota(locale:Locale,orderId?:string):Promise<{active:boolean;products:StoreQuotaAvailability[]}>{
 const query=new URLSearchParams({locale});
 if(orderId)query.set("store_order_id",orderId);
 const {data}=await api(`quota?${query}`);
 if(data===null)return {active:false,products:[]};
 return validate(()=>{
   const {products}=record(data);
   if(!Array.isArray(products))throw invalid();
   const seen=new Set<string>();
   return {active:true,products:products.map(row=>{
     const item=record(row),productId=storeOrderUuid(item.product_id);
     if(seen.has(productId))throw invalid();
     seen.add(productId);
     return {productId,availableUnits:csaUnits(orderId?item.available_units_for_order:item.available_units)};
   })};
 });
}
export async function getShippingQuote(provinceCode:string,wardCode:string){
 const {data}=await api("shipping-quote",post({province_code:provinceCode,ward_code:wardCode}));
 const {supported,shipping_fee_vnd:fee}=record(data);
 if(supported===false&&fee===null)return {supported,shippingFeeVnd:null};
 if(supported!==true||typeof fee!=="string"||!/^\d+$/.test(fee)||!Number.isSafeInteger(Number(fee)))throw invalid();
 return {supported,shippingFeeVnd:Number(fee)};
}
export function storeOrderHref(order:Pick<StoreOrder,"id"|"locale">){return `/store/orders/${order.id}/${order.locale}`;}

export type BuyAgainLine={saleMode:StoreSaleMode;productId:string;quantity:number;name:string;reason:"unavailable"|"out_of_stock"|"insufficient_stock"|"quantity_out_of_range"|null;product:StoreProductDetail|null};
export async function prepareBuyAgain(id:string,locale:Locale,isCurrent?:()=>boolean):Promise<BuyAgainLine[]>{
 const payload=await api(`user-orders/${encodeURIComponent(id.toLowerCase())}/buy-again?locale=${locale}`,{isCurrent},STORE_COMMERCE_VERSION);
 return validate(()=>{
   const data=record(payload.data);
   if(storeOrderUuid(data.order_id)!==id.toLowerCase()||!Array.isArray(data.lines)||!data.lines.length)throw invalid();
   const seen=new Set<string>();
   return data.lines.map(row=>{
     const {product_id,quantity,name,reason,sale_mode,product:rawProduct}=record(row);
     const productId=storeOrderUuid(product_id);
     if(!isStoreSaleMode(sale_mode)||seen.has(productId)||typeof quantity!=="number"||!Number.isSafeInteger(quantity)||quantity<1||
        typeof name!=="string"||!name.trim()||
        (reason!==null&&reason!=="unavailable"&&reason!=="out_of_stock"&&reason!=="insufficient_stock"&&reason!=="quantity_out_of_range"))throw invalid();
     seen.add(productId);
     const product=rawProduct===null?null:parseStoreProductDetail({data:rawProduct},{locale},STORE_COMMERCE_VERSION);
     if(product&&(product.id.toLowerCase()!==productId||product.sale_mode!==sale_mode))throw invalid();
     const expectedReason=!product?"unavailable":
       sale_mode==="weight"&&(quantity<(product.min_order_quantity??1)||quantity>storeQuantityCap(sale_mode))?"quantity_out_of_range":
       product.available_quantity===0?"out_of_stock":product.available_quantity<quantity?"insufficient_stock":null;
     if(reason!==expectedReason)throw invalid();
     return {productId,quantity,name,reason,product,saleMode:sale_mode};
   });
 });
}

export type {StoreCheckoutQuote,StoreQuoteLine} from "./store-order-model";
export type StoreQuoteRequest={delivery_date:string;locale:Locale;coupon_code?:string;guest?:{recipient_name:string;phone_number:string;province_code:string;ward_code:string;address:string};lines:{product_id:string;sale_mode?:StoreSaleMode;quantity:number;use_quota:boolean;expected_sale_configuration_fingerprint?:string}[]};
export async function getStoreQuote(input:StoreQuoteRequest,version:StoreCommerceVersion=1,saleConfigurationVersion?:StoreSaleConfigurationVersion):Promise<StoreCheckoutQuote>{
const {data}=await api("quote",post(input),version,saleConfigurationVersion);
 return validate(()=>{
   const quote=parseStoreCheckoutQuote(data,version,saleConfigurationVersion);
   const lines=new Map(input.lines.map(line=>[line.product_id.toLowerCase(),line]));
   if(quote.deliveryDate!==input.delivery_date||quote.lines.length!==input.lines.length||
      quote.couponCode!==(input.coupon_code??null)||
      Boolean(input.guest)!==(quote.shippingAddressUpdatedAt===null)||
      quote.lines.some(line=>{
       const requested=lines.get(line.product_id);
       return !requested||line.sale_mode!==requested.sale_mode||line.quantity!==requested.quantity||line.use_quota!==requested.use_quota||
        line.expected_sale_configuration_fingerprint!==requested.expected_sale_configuration_fingerprint;
      }))throw invalid();
   return quote;
 });
}
export async function getStoreDeliveryDates(){
 const {data}=await api("delivery-dates");
 return validate(()=>parseStoreDeliveryCalendar(data));
}
