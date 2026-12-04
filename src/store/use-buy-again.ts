"use client";
import {useLayoutEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {useAuth} from "@/auth/AuthProvider";
import {useNFV} from "@/state/NFVContext";
import {useStoreSession} from "./use-store-session";
import {prepareBuyAgain,type BuyAgainLine} from "./store-order-service";
import {pendingCheckoutOwner} from "./checkout-intent";
import {saveBuyAgain} from "./buy-again-session";
import {storeQuantityCap,STORE_MAX_LINE_QUANTITY,STORE_MAX_ORDER_LINES} from "./store-limits";
import {formatStorePurchaseWeight,formatStoreWeightKg} from "./store-format";
import type {Locale} from "@/types";
import type {StoreCart} from "./cart-checkout";
import {STORE_COPY} from "@/data/store-copy";

export function buyAgainMessage(lines:BuyAgainLine[],locale:Locale,products?:StoreCart){
 if(Object.values(products??{}).some(line=>line.saleConfigurationReview?.kind==="sale_mode_changed"))return STORE_COPY[locale].saleModeChanged;
 if(lines.length>STORE_MAX_ORDER_LINES)return locale==="vi"
  ?`Đơn cũ có hơn ${STORE_MAX_ORDER_LINES} sản phẩm khác nhau. Vui lòng chọn lại sản phẩm ở Cửa hàng.`
  :`The previous order has more than ${STORE_MAX_ORDER_LINES} different products. Choose products in the Store to continue.`;
 return lines.filter(line=>line.reason!==null||(line.saleMode!=="weight"&&line.quantity>STORE_MAX_LINE_QUANTITY)).map(line=>{
  const name=line.product?.name??line.name,available=line.product?.available_quantity??0;
  if(line.reason==="quantity_out_of_range"&&line.product){
   const min=formatStorePurchaseWeight(line.product.min_order_quantity??1,locale),quantity=formatStoreWeightKg(line.quantity,locale);
   if(line.quantity>storeQuantityCap("weight"))return locale==="vi"
    ?`Không thể mua lại: khối lượng cũ của ${name} vượt giới hạn. Vui lòng chọn lại ở Cửa hàng.`
    :`Cannot buy again: the previous weight for ${name} exceeds the limit. Choose a new weight in the Store.`;
   return locale==="vi"?`Không thể mua lại: ${name} cần chọn lại khối lượng. Đơn cũ đặt ${quantity}, mức mua tối thiểu hiện tại là ${min}.`
    :`Cannot buy again: choose a new weight for ${name}. The previous order used ${quantity}; the current minimum is ${min}.`;
  }
  const stock=line.saleMode==="weight"?formatStorePurchaseWeight(available,locale):available;
  const requested=line.saleMode==="weight"?formatStoreWeightKg(line.quantity,locale):line.quantity;
  if(line.reason===null)return locale==="vi"
   ?`Không thể mua lại: ${name} mua tối đa ${STORE_MAX_LINE_QUANTITY}, đơn cũ cần ${line.quantity}.`
   :`Cannot buy again: ${name} has a purchase limit of ${STORE_MAX_LINE_QUANTITY}. The previous order needs ${line.quantity}.`;
  if(locale==="vi")return `Không thể mua lại: ${name} ${line.reason==="unavailable"?"không còn được bán.":line.reason==="out_of_stock"?"đã hết hàng.":`chỉ còn ${stock}, đơn cũ cần ${requested}.`}`;
  return `Cannot buy again: ${name} ${line.reason==="unavailable"?"is no longer available.":line.reason==="out_of_stock"?"is out of stock.":`has only ${stock} available; the previous order needs ${requested}.`}`;
 }).join(" ");
}

type BuyAgainResult={busy:string|null;error:string;chooseAgain:boolean};
const idle:BuyAgainResult={busy:null,error:"",chooseAgain:false};

export function useBuyAgain(locale:Locale,active=true,accessIdentity?:string){
 const auth=useAuth(),{ui}=useNFV(),router=useRouter(),request=useStoreSession();
 const scopeKey=JSON.stringify([auth.status,auth.session?.subject,auth.session?.binding,ui.page,ui.productId,ui.accountTab,locale,active,accessIdentity]);
 const [state,setState]=useState(()=>({scope:{key:scopeKey},result:idle}));
 const {scope}=state;
 if(scope.key!==scopeKey)setState({scope:{key:scopeKey},result:idle});

 const lifecycle=useRef<{scope:typeof scope;locked:boolean}|null>(null);
 useLayoutEffect(()=>{
  lifecycle.current={scope,locked:false};
  return ()=>{lifecycle.current=null;};
 },[scope]);

 const start=async(orderId:string,isViewCurrent:()=>boolean=()=>true)=>{
  const owner=auth.status==="authenticated"?auth.session?.subject:null;
  const started=lifecycle.current;
  if(!owner||!active||!started||started.scope!==scope||started.locked||!isViewCurrent())return;
  started.locked=true;
  setState({scope,result:{...idle,busy:orderId}});
  const isCurrent=()=>lifecycle.current===started&&isViewCurrent();
  let error="",chooseAgain=false;
  try{
   if(pendingCheckoutOwner(window.sessionStorage,owner)!==null){
    error=locale==="vi"?"Lần đặt hàng trước chưa rõ kết quả. Mở checkout để kiểm tra trước khi mua lại.":"The previous checkout is unresolved. Open checkout to check it before buying again.";
    return;
   }
   const lines=await request(()=>prepareBuyAgain(orderId,locale,isCurrent),undefined,isCurrent);
   if(!isCurrent())return;
   error=buyAgainMessage(lines,locale);
   if(error){chooseAgain=true;return;}
   // Recheck after the network request; another checkout may have started meanwhile.
   if(pendingCheckoutOwner(window.sessionStorage,owner)!==null)throw Error("pending_checkout");
   saveBuyAgain(window.sessionStorage,{owner,orderId,sessionId:crypto.randomUUID(),products:Object.fromEntries(lines.map(line=>[line.productId,{
    saleMode:line.saleMode,quantity:line.quantity,saleConfigurationFingerprint:line.product?.sale_configuration_fingerprint,
   }]))});
   router.push(`/store/checkout/${locale}?source=buy-again`);
  }catch{
   error=locale==="vi"?"Chưa thể kiểm tra sản phẩm. Vui lòng thử lại.":"Products could not be checked. Please try again.";
  }finally{
   if(lifecycle.current===started){
    started.locked=false;
    setState({scope,result:isViewCurrent()?{busy:null,error,chooseAgain}:idle});
   }
  }
 };
 return {start,...(scope.key===scopeKey?state.result:idle)};
}
