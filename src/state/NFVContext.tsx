"use client";
import {createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction} from "react";
import type {AccountSubView, AccountTab, Address, Backend, CatalogData, Locale, Resource, Screen} from "@/types";
import {useAuth} from "@/auth/AuthProvider";
import {isUnauthorized} from "@/auth/auth-service";
import {isPublicAccessDenied} from "@/account/account-api";
import {localeFromPath,localScreenFromPath,navigationHrefForPage} from "@/data/main-navigation";
import {accountRouteState} from "@/lib/account-navigation";
import {syncBrowserRoute} from "@/lib/browser-navigation";
import * as coinsService from "@/account/coins-service";
import * as rewardsService from "@/account/rewards-service";
import * as referralsService from "@/account/referrals-service";
import * as csaService from "@/account/csa-service";
import * as shippingService from "@/account/shipping-service";
import {initialData,initialUI,recipientEmpty,refreshedOnReturn,shownBenefit,type Benefit,type UIState} from "./initial-state";
import {loadBlockedStoreProducts,loadCart,loadCartProducts,saveBlockedStoreProducts,saveCart,saveCartProducts} from "./cart-persistence";
import {parseStoredStoreProduct,type StoreProductCard} from "@/store/store-model";
import {copyWithFeedback,type ToastTone} from "@/lib/copy-feedback";
import {mergeStoreProductSnapshots} from "@/store/store-product-snapshots";
import {createCartProductRefreshCoordinator} from "@/store/cart-product-refresh";
import {clampStorePurchaseQuantity,hasUnverifiedStoreSaleChange,isStorePurchaseQuantity,sameStorePurchaseFields,storeAdditionBounds,storePurchaseBounds,storePurchaseProduct,STORE_MAX_ORDER_LINES} from "@/store/store-limits";
import {acknowledgeCartSaleConfiguration,cartRequiresProductReselection,isPendingCartWeightDraft,recordCartSaleConflict as recordSaleConflict,reviewCartSaleConfiguration,type SaleConfigurationConflict,type StoreCart} from "@/store/cart-checkout";
import {STORE_COMMERCE_VERSION} from "@/store/store-contract";
import {STORE_COPY} from "@/data/store-copy";

export {initialUI} from "./initial-state";
type Ctx = {
  cartHydrated:boolean; accountSessionKey:string;
  storeAvailability:Readonly<Record<string,number|null|undefined>>;
  data: CatalogData; setData: Dispatch<SetStateAction<CatalogData>>;
  ui: UIState; setUI: Dispatch<SetStateAction<UIState>>;
  patch: (update:Partial<UIState>)=>void; navigate:(page:Screen,opts?:{tab?:AccountTab;productId?:string;hub?:boolean;replace?:boolean})=>void;
  call: <T=unknown>(method:keyof Backend, arg?:unknown)=>Promise<T>;
  act: <T>(key:string, task:()=>Promise<T>, success?:string,onCurrentResult?:(result:T|undefined)=>void,expectedOwner?:string)=>Promise<T|undefined>;
  toast: (message:string,tone?:ToastTone)=>void; copyToClipboard:(value:string,isCurrent?:()=>boolean)=>Promise<boolean>; addCart:(product:StoreProductCard,quantity?:number,options?:{openCart?:boolean})=>void; cacheStoreProducts:(products:StoreProductCard[])=>void;
  recheckStoreProducts:(products:StoreProductCard[])=>void; refreshCheckoutProducts:(ids:readonly string[],isCurrent:()=>boolean)=>Promise<void>;
  recordCartSaleConflict:(conflict:SaleConfigurationConflict,snapshot:StoreCart)=>void;
  updateCart:(id:string,delta:number)=>void; setCartWeight:(id:string,grams:number)=>void; acknowledgeCartProduct:(id:string)=>void; retryCartProduct:(id:string)=>void; /** Whether the browser is leaving for the checkout. */ beginCheckout:()=>boolean;
  loadWards:(province:string,force?:boolean)=>Promise<void>; refreshResource:(resource:Resource)=>Promise<void>;
};
const privateResource:Partial<Record<keyof Backend,Resource>>={
  getShippingAddress:"address",saveShippingAddress:"address",getCSA:"csa",getCsaUsagePage:"csa",
  getCoins:"coins",getCoinsPage:"coins",
  getRewards:"rewards",getRewardHistoryPage:"rewards",redeemGift:"rewards",
  getReferrals:"referrals",getReferralsPage:"referrals",applyReferralCode:"referrals",
};
const actionResource:Readonly<Record<string,Resource>>={
  "save:address":"address","gift:redeem":"rewards","referral:apply":"referrals",
  "page:csa":"csa","page:coins":"coins","page:referrals":"referrals","page:rewards":"rewards","page:redemptions":"rewards","page:gifts":"rewards","points:latest":"rewards",
};
const Context=createContext<Ctx|null>(null);
const CATALOG_RECHECK_INTERVAL_MS=30_000;
function openCartForValidation(state:UIState):UIState {
  const loading=Object.keys(state.cart).map(id=>[id,"loading"] as const);
  return {...state,cartOpen:true,cartProductState:{...state.cartProductState,...Object.fromEntries(loading)}};
}
export function useNFV():Ctx {
  const ctx=useContext(Context);if(!ctx)throw Error("NFVProvider is required");return ctx;
}
export function NFVProvider({children,initialPage="home",initialLocale="vi",initialAccountTab="orders",initialAccountHubOpen=true,initialAccountSubView=null,initialReferrerCode=""}:{children:ReactNode;initialPage?:Screen;initialLocale?:Locale;initialAccountTab?:AccountTab;initialAccountHubOpen?:boolean;initialAccountSubView?:AccountSubView|null;initialReferrerCode?:string}){
  const auth=useAuth();
  const {expire}=auth;
  const [data,setData]=useState(initialData);
  const [ui,setUI]=useState<UIState>(()=>({...initialUI,page:initialPage,locale:initialLocale,accountTab:initialAccountTab,accountHubOpen:initialPage==="account"&&initialAccountHubOpen,accountSubView:initialPage==="account"?initialAccountSubView:null,referrerDraft:initialReferrerCode,
    // Back from checkout, Next draws the page again as it was first loaded, before the views opened since.
    // On a first load the address and the props agree.
    ...(initialPage==="account"&&typeof window!=="undefined"?accountRouteState(window.location):null)}));
  const currentCart=useRef(ui.cart);
  useLayoutEffect(()=>{currentCart.current=ui.cart},[ui.cart]);
  const [cartReady,setCartReady]=useState(false);
  const [storeAvailability,setStoreAvailability]=useState<Record<string,number|null|undefined>>({});
  const catalogRechecks=useRef(new Map<string,{product:StoreProductCard;locale:Locale;time:number}>());
  const cartValidation=useRef<{locale:Locale;drawerOpen:boolean;slugs:Map<string,string|null>}|null>(null);
  const [accountSessionKey,setAccountSessionKey]=useState("checking");
  const [addressSession,setAddressSession]=useState<typeof auth.session>(null);
  // Synchronous guards prevent double submits before React has committed the pending state.
  const activeActions=useRef(new Map<string,number>());
  // An unconditional address PUT remains in flight across same-owner auth epochs.
  const addressWrite=useRef<{owner:string}|null>(null);
  const verifiedAddress=useRef<{owner:string;value:Address|null}|null>(null);
  const currentAuth=useRef<typeof auth|null>(auth);
  useLayoutEffect(()=>{
    currentAuth.current=auth;
    if(auth.status==="authenticated"){
      if(addressWrite.current?.owner!==auth.session?.subject)addressWrite.current=null;
      if(verifiedAddress.current?.owner!==auth.session?.subject)verifiedAddress.current=null;
    }else if(auth.status==="guest"||auth.status==="expired")verifiedAddress.current=null;
    return ()=>{currentAuth.current=null;};
  },[auth]);
  const wardRequests=useRef(new Map<string,Promise<void>>());
  const loadedWards=useRef(new Set<string>());
  const authEpoch=useRef(0);
  useLayoutEffect(()=>()=>{authEpoch.current+=1},[auth.status,auth.session]);
  const giftIntentOwner=useRef<string|null>(null);
  const resourceSequences=useRef(new Map<Resource,number>());
  const resourceRetirements=useRef(new Map<Resource,number>());
  /** How often the customer came back to this browser tab, and the count when each resource was last read. */
  const [returns,setReturns]=useState(0);
  const returnCount=useRef(0),readAtReturn=useRef(new Map<Resource,number>());
  const latestData=useRef(data);
  useLayoutEffect(()=>{latestData.current=data},[data]);
  const beginResourceRequest=useCallback((resource:Resource)=>{
    const sequence=(resourceSequences.current.get(resource)??0)+1,epoch=authEpoch.current;
    resourceSequences.current.set(resource,sequence);
    return ()=>epoch===authEpoch.current&&resourceSequences.current.get(resource)===sequence;
  },[]);
  const patch=useCallback((change:Partial<UIState>)=>setUI(s=>{
    const next={...s,...change};
    return change.cartOpen&&!s.cartOpen?openCartForValidation(next):next;
  }),[]);
  const toast=useCallback((message:string,tone:ToastTone="success")=>setUI(s=>({...s,toast:message,toastTone:tone,toastSequence:s.toastSequence+1})),[]);
  const copyToClipboard=useCallback((value:string,isCurrent?:()=>boolean)=>copyWithFeedback(value,ui.locale,toast,isCurrent),[ui.locale,toast]);
  const cartRefresh=useMemo(()=>createCartProductRefreshCoordinator({
    version:STORE_COMMERCE_VERSION,
    onState:(id,state,confirmWithRequote)=>{
      if(state==="unavailable")setStoreAvailability(current=>({...current,[id]:null}));
      setUI(current=>{
        if(!current.cart[id])return current;
        const cartProductState={...current.cartProductState,[id]:state};
        if(state!=="unavailable"||!confirmWithRequote)return {...current,cartProductState};
        const cartProductNotice={...current.cartProductNotice};
        delete cartProductNotice[id];
        return {...current,cartProductState,cartProductNotice};
      });
    },
    onReady:(id,product,notice)=>{
      const validation=cartValidation.current;
      if(validation?.slugs.has(id))validation.slugs.set(id,product.slug);
      setStoreAvailability(current=>({...current,[id]:product.available_quantity}));
      setData(current=>({...current,storeProducts:{...current.storeProducts,[id]:product}}));
      setUI(current=>{
        const entry=current.cart[id];
        if(!entry)return current;
        const reviewed=reviewCartSaleConfiguration(entry,product.sale_mode??"unit",product.sale_configuration_fingerprint);
        const cart=reviewed===entry?current.cart:{...current.cart,[id]:reviewed};
        const applyCSA=reviewed!==entry&&current.applyCSA?.[id]&&!product.csa_quota_group?{...current.applyCSA}:current.applyCSA;
        if(applyCSA!==current.applyCSA)delete applyCSA[id];
        const cartProductNotice={...current.cartProductNotice};
        if(notice)cartProductNotice[id]=notice;
        return {...current,cart,applyCSA,cartProductState:{...current.cartProductState,[id]:"ready"},cartProductNotice};
      });
    },
  }),[]);
  const restoreCart=useCallback(()=>{
    const {cart,cartWeightDrafts}=loadCart(window.sessionStorage);
    const cached=Object.fromEntries(Object.entries(loadCartProducts(window.sessionStorage)).flatMap(([id,value])=>{
      const product=parseStoredStoreProduct(value);
      return product?.id===id?[[id,product] as const]:[];
    }));
    setData(state=>({...state,storeProducts:cached}));setUI(state=>({...state,cart,cartWeightDrafts,cartProductState:Object.fromEntries(Object.keys(cart).map(id=>[id,"loading"]))}));
    setStoreAvailability(loadBlockedStoreProducts(window.sessionStorage));
    setCartReady(true);
  },[]);
  useEffect(()=>{restoreCart()},[restoreCart]);
  useEffect(()=>{
    if(cartReady)saveCart(window.sessionStorage,ui.cart,ui.cartWeightDrafts);
  },[cartReady,ui.cart,ui.cartWeightDrafts]);
  useEffect(()=>{if(cartReady)saveCartProducts(window.sessionStorage,data.storeProducts)},[cartReady,data.storeProducts]);
  const wantsCartValidation=ui.cartOpen||ui.page==="checkout";
  useEffect(()=>{
    if(!cartReady||!wantsCartValidation){cartValidation.current=null;return}
    let validation=cartValidation.current;
    if(!validation||validation.locale!==ui.locale||ui.cartOpen&&!validation.drawerOpen){
      validation={locale:ui.locale,drawerOpen:ui.cartOpen,slugs:new Map()};
      cartValidation.current=validation;
    }
    validation.drawerOpen=ui.cartOpen;
    for(const id of validation.slugs.keys())if(!ui.cart[id])validation.slugs.delete(id);
    for(const id of Object.keys(ui.cart)){
      const cached=data.storeProducts[id];
      const slug=cached?.catalogSlug??cached?.slug??null;
      if(validation.slugs.get(id)===slug)continue;
      validation.slugs.set(id,slug);
      if(!cached){
        setUI(state=>({...state,cartProductState:{...state.cartProductState,[id]:"unavailable"}}));
        continue;
      }
      void cartRefresh.refresh({id,cached,locale:ui.locale},{reusePending:true});
    }
  },[cartReady,wantsCartValidation,ui.cartOpen,ui.locale,ui.cart,data.storeProducts,cartRefresh]);
  useEffect(()=>()=>{
    cartValidation.current=null;
    cartRefresh.cancelAll();
  },[cartRefresh]);
  useEffect(()=>{if(cartReady)saveBlockedStoreProducts(window.sessionStorage,storeAvailability)},[cartReady,storeAvailability]);
  useEffect(()=>{if(!ui.toast)return;const t=setTimeout(()=>patch({toast:""}),2200);return ()=>clearTimeout(t);},[ui.toast,ui.toastSequence,patch]);
  const retireResource=useCallback((resource:Resource)=>{
    resourceSequences.current.set(resource,(resourceSequences.current.get(resource)??0)+1);
    resourceRetirements.current.set(resource,(resourceRetirements.current.get(resource)??0)+1);
    if(resource==="address")verifiedAddress.current=null;
    setData(state=>resource==="address"?{...state,shippingAddress:null,addresses:[]}:{...state,[resource]:null});
    setUI(state=>({...state,accountFetchState:{...state.accountFetchState,[resource]:"error"},
      ...(resource==="address"?{addressEditing:false}:resource==="rewards"?{giftIntent:null}:{})}));
  },[]);
  const call=useCallback(async<T,>(method:keyof Backend,arg?:unknown):Promise<T>=>{
    const epoch=authEpoch.current;
    const resource=privateResource[method],sequence=resource&&resourceSequences.current.get(resource);
    try {
      if(method==="getCoins")return await coinsService.getCoins(arg as CatalogData["coins"]) as T;
      if(method==="getCoinsPage")return await coinsService.getCoinsPage(arg as {cursor?:string|null}) as T;
      if(method==="getRewards")return await rewardsService.getRewards(ui.locale,arg as CatalogData["rewards"]) as T;
      if(method==="getRewardGiftsPage")return await rewardsService.getRewardGiftsPage({...(arg as {cursor?:string|null}),locale:ui.locale}) as T;
      if(method==="getRewardHistoryPage")return await rewardsService.getRewardHistoryPage({...(arg as {type:"points"|"redemptions";cursor?:string|null}),locale:ui.locale}) as T;
      if(method==="redeemGift")return await rewardsService.redeemGift({...(arg as {giftId:string;idempotencyKey:string}),locale:ui.locale}) as T;
      if(method==="getReferrals")return await referralsService.getReferrals(arg as CatalogData["referrals"]) as T;
      if(method==="getReferralsPage")return await referralsService.getReferralsPage(arg as {cursor?:string|null}) as T;
      if(method==="applyReferralCode")return await referralsService.applyReferralCode(arg as {code:string}) as T;
      if(method==="getCSA")return await csaService.getCSA(ui.locale) as T;
      if(method==="getCsaUsagePage")return await csaService.getCsaUsagePage({...(arg as {cursor?:string|null;limit?:number}),locale:ui.locale}) as T;
      if(method==="getShippingAddress")return await shippingService.getShippingAddress(ui.locale) as T;
      if(method==="saveShippingAddress"){
        const address=arg as Address;
        return await shippingService.saveShippingAddress({name:address.name,phone:address.phone,provinceCode:address.provinceCode??"",provinceName:address.city,wardCode:address.wardCode??"",wardName:address.ward,address:address.detail}) as T;
      }
      const fn=typeof window!=="undefined" ? window.NFV_BACKEND?.[method] : undefined;
      if(typeof fn!=="function")throw new Error(ui.locale==="en"?`API is not connected: ${method}`:`Chưa kết nối API: ${method}`);
      return await (arg===undefined ? (fn as ()=>Promise<T>).call(window.NFV_BACKEND) : (fn as (a:unknown)=>Promise<T>).call(window.NFV_BACKEND,arg));
    }
    catch(error){
      if(epoch===authEpoch.current){
        if(isUnauthorized(error))expire();
        else if(resource&&resourceSequences.current.get(resource)===sequence&&isPublicAccessDenied(error))retireResource(resource);
      }
      throw error;
    }
  },[expire,retireResource,ui.locale]);
  /** `quiet` reads behind what is shown: no loading state, and a failure changes nothing. */
  const fetchAddress=useCallback(async(quiet=false)=>{
    const session=currentAuth.current;
    const owner=session?.status==="authenticated"?session.session?.subject:null;
    if(!owner||addressWrite.current?.owner===owner)return;
    const current=beginResourceRequest("address");
    readAtReturn.current.set("address",returnCount.current);
    if(!quiet)setUI(s=>({...s,accountFetchState:{...s.accountFetchState,address:"loading"}}));
    try{
      const value=await call<Address|null>("getShippingAddress");
      if(!current()||currentAuth.current?.status!=="authenticated"||currentAuth.current.session?.subject!==owner)return;
      verifiedAddress.current={owner,value};
      setData(s=>({...s,shippingAddress:value}));
      setUI(s=>({...s,accountFetchState:{...s.accountFetchState,address:"ready"}}));
    }catch{
      if(!current())return;
      if(quiet)readAtReturn.current.delete("address");
      else setUI(s=>({...s,accountFetchState:{...s.accountFetchState,address:"error"}}));
    }
  },[beginResourceRequest,call]);
  // A save may settle after its closure's locale/session has been replaced.
  const latestAddressFetch=useRef(fetchAddress);
  useLayoutEffect(()=>{latestAddressFetch.current=fetchAddress;},[fetchAddress]);
  const act=useCallback(async<T,>(key:string,task:()=>Promise<T>,success?:string,onCurrentResult?:(result:T|undefined)=>void,expectedOwner?:string):Promise<T|undefined>=>{
    const epoch=authEpoch.current;
    const resource=actionResource[key],accessRevision=resource&&resourceRetirements.current.get(resource);
    const owner=currentAuth.current?.status==="authenticated"?currentAuth.current.session?.subject:null;
    const isAddress=key==="save:address";
    if(expectedOwner!==undefined&&expectedOwner!==owner||activeActions.current.get(key)===epoch||isAddress&&(!owner||addressWrite.current?.owner===owner))return undefined;
    const write=isAddress?{owner:owner!}:null;
    if(write)addressWrite.current=write;
    activeActions.current.set(key,epoch);
    // Retire address reads started before the unconditional write.
    if(write)beginResourceRequest("address");
    const current=()=>epoch===authEpoch.current&&activeActions.current.get(key)===epoch&&
      (!resource||resourceRetirements.current.get(resource)===accessRevision);
    const currentAddressOwner=()=>!!write&&addressWrite.current===write&&currentAuth.current?.status==="authenticated"&&
      currentAuth.current.session?.subject===write.owner&&resourceRetirements.current.get("address")===accessRevision;
    let addressAccepted=false;
    setUI(s=>({...s,busyKeys:[...s.busyKeys.filter(item=>item!==key),key],error:""}));
    try {
      const result=await task();
      if(!current())return undefined;
      if(write){
        beginResourceRequest("address");
        verifiedAddress.current={owner:write.owner,value:result as Address};
        addressAccepted=true;
        setUI(s=>({...s,accountFetchState:{...s.accountFetchState,address:"ready"}}));
      }
      if(success)toast(success);
      // Ignored and duplicate actions never invoke UI completion handlers.
      onCurrentResult?.(result);
      return result;
    } catch(e) {
      if(current()||currentAddressOwner()){
        // A failure says nothing about a cancelled GET or an ambiguous PUT outcome.
        setUI(s=>({...s,error:e instanceof Error?e.message:(ui.locale==="en"?"Unable to complete the action. Please try again.":"Không thể thực hiện. Vui lòng thử lại.")}));
        if(current())onCurrentResult?.(undefined);
      }
      return undefined;
    } finally {
      const revalidate=currentAddressOwner()&&!addressAccepted;
      const releaseAddress=!!write&&addressWrite.current===write;
      if(releaseAddress)addressWrite.current=null;
      // A late completion must not release a newer owner's action with the same key.
      if(activeActions.current.get(key)===epoch){
        activeActions.current.delete(key);
        if(epoch===authEpoch.current||releaseAddress&&currentAuth.current?.session?.subject===write?.owner)setUI(s=>({...s,busyKeys:s.busyKeys.filter(item=>item!==key)}));
      }
      // Never replay the PUT. A fresh GET resolves both uncertain failures and
      // successful writes whose editor/session epoch was retired while saving.
      if(revalidate)await latestAddressFetch.current();
    }
  },[beginResourceRequest,toast,ui.locale]);
  const navigate=useCallback((page:Screen,opts?:{tab?:AccountTab;productId?:string;hub?:boolean;replace?:boolean})=>{
    // Only locally implemented screens own their own public URLs.
    if(typeof window!=="undefined"){
      const href=navigationHrefForPage(page,ui.locale,opts?.tab,opts?.productId);
      if(syncBrowserRoute(window,href,{replace:opts?.replace}))return;
    }
    setUI(s=>({...s,page,cartOpen:false,
      accountTab:opts?.tab??(page==="account"?"orders":s.accountTab),
      accountHubOpen:opts?.hub??(page==="account"&&!opts?.tab),accountSubView:null,
      productId:opts?.productId??s.productId,error:""}));
    if(typeof window!=="undefined")window.scrollTo({top:0,behavior:"instant"});
  },[ui.locale]);
  useEffect(()=>{
    const handlePopState=()=>{
      const page=localScreenFromPath(window.location.pathname);
      if(page)setUI(s=>({...s,page,locale:localeFromPath(window.location.pathname),
        accountHubOpen:page==="account",...accountRouteState(window.location),cartOpen:false}));
    };
    window.addEventListener("popstate",handlePopState);
    return ()=>window.removeEventListener("popstate",handlePopState);
  },[]);
  // A page the browser restores on Back still has the cart it was left with. The checkout may have
  // ordered that cart since.
  useEffect(()=>{
    const handlePageShow=(event:PageTransitionEvent)=>{
      if(!event.persisted)return;
      cartValidation.current=null;
      restoreCart();
      patch({cartOpen:false});
    };
    window.addEventListener("pageshow",handlePageShow);
    return ()=>window.removeEventListener("pageshow",handlePageShow);
  },[restoreCart,patch]);
  const recheckStoreProducts=useCallback((products:StoreProductCard[])=>{
    if(wantsCartValidation)return;
    const now=Date.now();
    for(const product of products){
      const stock=storeAvailability[product.id];
      const snapshot=data.storeProducts[product.id];
      if(stock===undefined&&(!ui.cart[product.id]||!hasUnverifiedStoreSaleChange(product,snapshot,stock)))continue;
      if(stock===product.available_quantity&&(!snapshot||sameStorePurchaseFields(snapshot,product)))continue;
      const previous=catalogRechecks.current.get(product.id);
      if(previous?.locale===ui.locale&&previous.product.slug===product.slug&&
         sameStorePurchaseFields(previous.product,product)&&now-previous.time<CATALOG_RECHECK_INTERVAL_MS)continue;
      catalogRechecks.current.set(product.id,{product,locale:ui.locale,time:now});
      const cached=snapshot&&snapshot.slug!==product.slug?{...snapshot,catalogSlug:product.slug}:snapshot??product;
      void cartRefresh.refresh({id:product.id,cached,locale:ui.locale});
    }
  },[cartRefresh,data.storeProducts,storeAvailability,ui.cart,ui.locale,wantsCartValidation]);
  const refreshCheckoutProducts=useCallback(async(ids:readonly string[],isCurrent:()=>boolean)=>{
    if(!isCurrent())return;
    await Promise.all(ids.map(async id=>{
      const cached=data.storeProducts[id];
      if(!cached)return;
      const result=await cartRefresh.refresh({id,cached,locale:ui.locale},{isCurrentRequote:isCurrent});
      if(result==="error"&&isCurrent()){
        setUI(current=>({...current,cartProductState:{...current.cartProductState,[id]:"error"}}));
        throw Error("refresh_failed");
      }
    }));
  },[cartRefresh,data.storeProducts,ui.locale]);
  const recordCartSaleConflict=useCallback((conflict:SaleConfigurationConflict,snapshot:StoreCart)=>{
    if(currentCart.current[conflict.productId]!==snapshot[conflict.productId])return;
    cartRefresh.cancel(conflict.productId);
    setUI(current=>{
      const cart=recordSaleConflict(current.cart,conflict,snapshot);
      if(cart===current.cart)return current;
      // Save the evidence before starting any authoritative refresh.
      saveCart(window.sessionStorage,cart,current.cartWeightDrafts);
      return {...current,cart,cartProductState:{...current.cartProductState,[conflict.productId]:"loading"}};
    });
  },[cartRefresh]);
  const cacheStoreProducts=useCallback((products:StoreProductCard[])=>{
    const renamed=products.filter(product=>{
      const cached=data.storeProducts[product.id];
      return ui.cart[product.id]&&cached&&cached.slug!==product.slug&&cached.catalogSlug!==product.slug;
    });
    if(renamed.length){
      for(const product of renamed)cartRefresh.cancel(product.id);
      setUI(current=>({...current,cartProductState:{...current.cartProductState,...Object.fromEntries(renamed.map(product=>[product.id,"loading" as const]))}}));
    }
    recheckStoreProducts(products);
    setData(state=>({...state,storeProducts:mergeStoreProductSnapshots(state.storeProducts,products,ui.cart,storeAvailability)}));
  },[cartRefresh,data.storeProducts,recheckStoreProducts,storeAvailability,ui.cart]);
  const addCart=useCallback((product:StoreProductCard,quantity=1,{openCart=true}:{openCart?:boolean}={})=>{
    if(!cartReady)return;
    const verified=storeAvailability[product.id];
    const cached=data.storeProducts[product.id];
    if(ui.cart[product.id]&&hasUnverifiedStoreSaleChange(product,cached,verified))return;
    const purchaseProduct=storePurchaseProduct(product,cached,verified);
    const saleMode=purchaseProduct.sale_mode??"unit";
    if(verified===null||saleMode!==(product.sale_mode??"unit")){toast(ui.locale==="en"?"Product is no longer available":"Sản phẩm không còn bán","error");return}
    const bounds=storePurchaseBounds(purchaseProduct,verified);
    if(bounds.max===0){toast(ui.locale==="en"?"This product is out of stock.":"Sản phẩm hiện đã hết hàng.","error");return}
    setData(state=>({...state,storeProducts:mergeStoreProductSnapshots(state.storeProducts,[product],ui.cart,storeAvailability)}));
    setUI(s=>{
      if(s.checkoutLocked)return s;
      const toastSequence=s.toastSequence+1,entry=s.cart[product.id],count=entry?.quantity??0;
      if(!count&&Object.keys(s.cart).length>=STORE_MAX_ORDER_LINES){
        const next={...s,toastSequence,toastTone:"error" as const,toast:ui.locale==="en"?`Your cart can contain up to ${STORE_MAX_ORDER_LINES} different products.`:`Giỏ hàng tối đa ${STORE_MAX_ORDER_LINES} sản phẩm khác nhau.`};
        return openCart&&!s.cartOpen?openCartForValidation(next):next;
      }
      const nextCount=count+quantity;
      if(cartRequiresProductReselection(entry,saleMode)||!isStorePurchaseQuantity(quantity,storeAdditionBounds(bounds,count))){
        const next:UIState={...s,toastSequence,toastTone:"error",toast:STORE_COPY[ui.locale].cannotAddQuantity};
        return openCart&&!s.cartOpen?openCartForValidation(next):next;
      }
      const cartProductNotice={...s.cartProductNotice};
      if(!count)delete cartProductNotice[product.id];
      let cartWeightDrafts=s.cartWeightDrafts;
      const draft=cartWeightDrafts?.[product.id];
      if(saleMode==="weight"&&draft&&!isPendingCartWeightDraft(draft,count)){
        cartWeightDrafts={...cartWeightDrafts};
        delete cartWeightDrafts[product.id];
      }
      const next:UIState={...s,
        cart:{...s.cart,[product.id]:entry?{...entry,quantity:nextCount}:{
          saleMode,quantity:nextCount,saleConfigurationFingerprint:purchaseProduct.sale_configuration_fingerprint,
        }},
        cartWeightDrafts,
        cartProductState:{...s.cartProductState,[product.id]:count?s.cartProductState[product.id]:"loading"},
        cartProductNotice,toastSequence,toastTone:"success",toast:ui.locale==="en"?"Added to cart":"Đã thêm vào giỏ",
      };
      return openCart&&!s.cartOpen?openCartForValidation(next):next;
    });
  },[cartReady,data.storeProducts,storeAvailability,ui.cart,toast,ui.locale]);
  const changeCartQuantity=useCallback((id:string,value:number,operation:"unit_delta"|"weight_set"|"remove")=>{
    if(!Number.isSafeInteger(value))return;
    if(operation==="remove"&&!ui.checkoutLocked)cartRefresh.cancel(id);
    const product=data.storeProducts[id],verified=storeAvailability[id];
    setUI(s=>{
      const entry=s.cart[id];
      if(!entry||s.checkoutLocked)return s;
      if(operation!=="remove"&&entry.saleConfigurationReview?.kind==="sale_mode_changed")return s;
      if(operation==="weight_set"&&entry.saleMode!=="weight")return s;
      if(operation==="unit_delta"&&entry.saleMode!=="unit")return s;
      const next=operation==="remove"?0:operation==="weight_set"?value:entry.quantity+value;
      if(next===entry.quantity)return s;
      if(next>0){
        if((operation==="weight_set"||value>0)&&(!product||(product.sale_mode??"unit")!==entry.saleMode||
           s.cartProductState[id]!=="ready"||!isStorePurchaseQuantity(next,storePurchaseBounds(product,verified))))return s;
        return {...s,cart:{...s.cart,[id]:{...entry,quantity:next}}};
      }
      if(operation==="weight_set")return s;
      const cart={...s.cart},cartWeightDrafts={...s.cartWeightDrafts},applyCSA={...s.applyCSA},cartProductNotice={...s.cartProductNotice},cartProductState={...s.cartProductState};
      delete cart[id];delete cartWeightDrafts[id];delete applyCSA[id];delete cartProductNotice[id];delete cartProductState[id];
      return {...s,cart,cartWeightDrafts,applyCSA,cartProductNotice,cartProductState};
    });
  },[cartRefresh,data.storeProducts,storeAvailability,ui.checkoutLocked]);
  const updateCart=useCallback((id:string,delta:number)=>{
    const entry=ui.cart[id];
    if(!entry)return;
    changeCartQuantity(id,delta,entry.quantity+delta<=0?"remove":"unit_delta");
  },[changeCartQuantity,ui.cart]);
  const setCartWeight=useCallback((id:string,grams:number)=>changeCartQuantity(id,grams,"weight_set"),[changeCartQuantity]);
  const acknowledgeCartProduct=useCallback((id:string)=>{
    const product=data.storeProducts[id];
    const bounds=product?storePurchaseBounds(product,storeAvailability[id]):null;
    setUI(s=>{
      const entry=s.cart[id];
      if(!entry||s.cartProductState[id]!=="ready")return s;
      let line=entry;
      if(entry.saleConfigurationReview){
        line=acknowledgeCartSaleConfiguration(entry,product?.sale_configuration_fingerprint);
        if(line===entry)return s;
      }
      // The buyer takes the new stock bound as well: a quantity outside it moves to its edge.
      let cartWeightDrafts=s.cartWeightDrafts;
      const quantity=bounds&&bounds.max>0?clampStorePurchaseQuantity(line.quantity,bounds):line.quantity;
      if(quantity!==line.quantity){
        line={...line,quantity};
        cartWeightDrafts={...cartWeightDrafts};
        delete cartWeightDrafts[id];
      }
      const cartProductNotice={...s.cartProductNotice};
      delete cartProductNotice[id];
      return {...s,cart:line===entry?s.cart:{...s.cart,[id]:line},cartWeightDrafts,cartProductNotice};
    });
  },[data.storeProducts,storeAvailability]);
  const retryCartProduct=useCallback((id:string)=>{
    const cached=data.storeProducts[id];
    if(!cached||!ui.cart[id]){
      setUI(state=>({...state,cartProductState:{...state.cartProductState,[id]:"unavailable"}}));
      return;
    }
    void cartRefresh.refresh({id,cached,locale:ui.locale});
  },[cartRefresh,data.storeProducts,ui.cart,ui.locale]);
  const beginCheckout=useCallback(()=>{
    const href=navigationHrefForPage("checkout",ui.locale)??`/store/checkout/${ui.locale}`;
    const {pathname,search}=window.location;
    // The checkout of this cart is already open, maybe with a draft it resumed. A buy-again one is not.
    const open=pathname===href&&new URLSearchParams(search).get("source")!=="buy-again";
    // The checkout has its own document. Drawing it here as well would read everything twice.
    if(!open&&syncBrowserRoute(window,href))return true;
    patch({cartOpen:false});
    window.scrollTo({top:0,behavior:"instant"});
    return false;
  },[ui.locale,patch]);
  const loadWards=useCallback((province:string,force=false):Promise<void>=>{
    if(!province)return Promise.resolve();
    const existing=wardRequests.current.get(province);
    if(existing)return existing;
    if(loadedWards.current.has(province)&&!force)return Promise.resolve();

    setUI(s=>({...s,wardFetchState:{...s.wardFetchState,[province]:"loading"}}));
    const request=Promise.resolve().then(async()=>{
      try {
        const backend=window.NFV_BACKEND;
        if(!backend?.getProvinces||!backend.getWards)throw new Error("Chưa kết nối dữ liệu địa chỉ.");
        const provinces=await backend.getProvinces();
        const code=Array.isArray(provinces)?provinces.find(row=>row?.name===province)?.code:null;
        if(!code)throw new Error("Không tìm thấy tỉnh/thành phố.");
        const rows=await backend.getWards(String(code));
        if(!Array.isArray(rows))throw new Error("Dữ liệu xã/phường không hợp lệ.");
        const wards=rows.filter(row=>typeof row?.name==="string"&&row.name.trim()).map(row=>row.name as string);
        setData(s=>({...s,wards:{...s.wards,[province]:wards}}));
        loadedWards.current.add(province);
        setUI(s=>({...s,wardFetchState:{...s.wardFetchState,[province]:"ready"}}));
      } catch {
        // A failed request is not an empty list: keep the retry action available.
        setUI(s=>({...s,wardFetchState:{...s.wardFetchState,[province]:"error"}}));
      } finally {
        wardRequests.current.delete(province);
      }
    });
    wardRequests.current.set(province,request);
    return request;
  },[]);
  /** `quiet` as for the address. It also keeps the pages already loaded. */
  const fetchBenefit=useCallback(async(resource:Benefit,quiet=false)=>{
    const current=beginResourceRequest(resource);
    const name=({csa:"getCSA",coins:"getCoins",rewards:"getRewards",referrals:"getReferrals"} as const)[resource];
    readAtReturn.current.set(resource,returnCount.current);
    if(!quiet)setUI(s=>({...s,accountFetchState:{...s.accountFetchState,[resource]:"loading"}}));
    try {
      let shown:CatalogData[Benefit],value:unknown;
      do{
        shown=latestData.current[resource];
        value=await call(name,quiet?shown:undefined);
        if(!current())return;
        // An action or a next page has changed the data since, and this answer may not have it.
      }while(quiet&&latestData.current[resource]!==shown);
      setData(s=>quiet&&s[resource]!==shown?s:{...s,[resource]:value});
      setUI(s=>({...s,accountFetchState:{...s.accountFetchState,[resource]:"ready"}}));
    } catch {
      if(!current())return;
      if(quiet)readAtReturn.current.delete(resource);
      else setUI(s=>({...s,accountFetchState:{...s.accountFetchState,[resource]:"error"}}));
    }
  },[beginResourceRequest,call]);
  const refreshResource=useCallback(async(resource:Resource)=>{
    if(!data.authenticated)return;
    await (resource==="address"?fetchAddress():fetchBenefit(resource));
  },[data.authenticated,fetchAddress,fetchBenefit]);
  // Address lookup data is public and does not depend on the customer's session.
  useEffect(()=>{
    let active=true;
    const backend=window.NFV_BACKEND;
    if(!backend)return;
    const safe=async<T,>(key:keyof Backend,apply:(value:T)=>void)=>{
      if(typeof backend[key]!=="function")return;
      try{const value=await call<T>(key);if(active)apply(value);}
      catch(error){console.error("NFV public data:",key,error);}
    };
    void Promise.all([
      safe<{code:string;name:string}[]>("getProvinces",value=>setData(s=>({...s,provinces:Array.isArray(value)?value.filter(x=>x?.code&&x?.name).map(x=>x.name):[]})))
    ]);
    return ()=>{active=false;};
  },[call]);

  // One session owner (AuthProvider); reload private resources whenever it changes.
  useEffect(()=>{
    const epoch=++authEpoch.current;
    if(auth.status!=="checking"){
      const owner=auth.status==="authenticated"?auth.session?.subject??null:null;
      if(giftIntentOwner.current!==owner){
        const previousOwner=giftIntentOwner.current;
        giftIntentOwner.current=owner;
        setUI(s=>({...s,giftIntent:null,...(previousOwner?{referrerDraft:"",referrerError:"",addressEditing:false,visible:{}}:{})}));
      }
    }
    const pendingAddress=addressWrite.current;
    setUI(s=>({...s,busyKeys:pendingAddress&&auth.status==="authenticated"&&pendingAddress.owner===auth.session?.subject?["save:address"]:[],error:""}));
    let active=true;
    const stillCurrent=()=>active&&epoch===authEpoch.current;
    if(auth.status!=="authenticated"){
      if(auth.status!=="checking"){
        setAccountSessionKey(auth.status);
        setData(s=>({...s,authenticated:false,hasCSA:false,profile:{name:"",phone:"",email:"",dateOfBirth:null},
          addresses:[],shippingAddress:null,csa:null,coins:null,rewards:null,referrals:null}));
        setUI(s=>({...s,recipient:{...recipientEmpty},accountFetchState:{},applyCSA:{},
          couponCode:"",couponAmount:0,couponDraft:"",addressEditing:false,
          giftIntent:null,referrerDraft:"",referrerError:"",visible:{}}));
      }
      return ()=>{active=false;};
    }
    setAccountSessionKey(auth.session?.subject??"");
    setAddressSession(auth.session);
    setData(s=>({...s,authenticated:true,hasCSA:!!auth.session?.hasCSA,
      profile:{name:"",phone:"",email:"",dateOfBirth:null,...auth.session?.profile},
      addresses:[],shippingAddress:verifiedAddress.current&&verifiedAddress.current.owner===auth.session?.subject?verifiedAddress.current.value:null,csa:null,coins:null,rewards:null,referrals:null}));
    setUI(s=>({...s,accountFetchState:{address:"loading"}}));
    const backend=window.NFV_BACKEND;
    const safe=async<T,>(method:keyof Backend,apply:(value:T)=>void)=>{
      if(typeof backend?.[method]!=="function")return;
      try{const value=await call<T>(method);if(stillCurrent())apply(value);}
      catch(error){if(stillCurrent())console.error("NFV account data:",method,error);}
    };
    void Promise.all([
      fetchAddress(),
      safe<Address|null>("getAddress",v=>setData(s=>({...s,addresses:v?[v]:[]})))
    ]);
    return ()=>{active=false;};
  },[auth.status,auth.session,call,fetchAddress,ui.locale]);
  // After the effect above, which starts the session these reads belong to.
  const benefit=shownBenefit(ui),benefitState=benefit&&ui.accountFetchState[benefit];
  useEffect(()=>{
    if(auth.status==="authenticated"&&benefit&&!benefitState)void fetchBenefit(benefit);
  },[auth.status,auth.session,benefit,benefitState,fetchBenefit]);
  useEffect(()=>{
    const onVisible=()=>{if(document.visibilityState==="visible")setReturns(returnCount.current+=1);};
    document.addEventListener("visibilitychange",onVisible);
    return ()=>document.removeEventListener("visibilitychange",onVisible);
  },[]);
  // What was read before the customer last came back is read again behind the page, at once or when
  // it is next on screen.
  const refreshed=refreshedOnReturn(ui),refreshedState=refreshed&&ui.accountFetchState[refreshed];
  useEffect(()=>{
    // Orders add and spend xu, so the balance is read again each time its tab opens.
    if(refreshed!=="coins")readAtReturn.current.delete("coins");
    if(auth.status!=="authenticated"||addressSession!==auth.session||!refreshed)return;
    if(refreshedState!=="ready"&&refreshedState!=="error"||readAtReturn.current.get(refreshed)===returns)return;
    void (refreshed==="address"?fetchAddress(true):fetchBenefit(refreshed,true));
  },[auth.status,auth.session,addressSession,refreshed,refreshedState,returns,fetchAddress,fetchBenefit]);
  // The old address can still be in React state before the new session effect runs.
  const visibleUI=useMemo(()=>{
    const cartProductNotice={...ui.cartProductNotice},cartProductState={...ui.cartProductState};
    for(const [id,line] of Object.entries(ui.cart)){
      const review=line.saleConfigurationReview;
      if(!review)continue;
      cartProductNotice[id]=review.kind;
      if(review.kind==="sale_mode_changed")cartProductState[id]=review.kind;
    }
    const accountFetchState=auth.status==="authenticated"&&addressSession!==auth.session
      ? {...ui.accountFetchState,address:"loading" as const,csa:"loading" as const}:ui.accountFetchState;
    return {...ui,cartProductNotice,cartProductState,accountFetchState};
  },[ui,auth.status,auth.session,addressSession]);
  const value=useMemo(()=>({cartHydrated:cartReady,accountSessionKey,storeAvailability,data,setData,ui:visibleUI,setUI,patch,navigate,call,act,toast,copyToClipboard,addCart,cacheStoreProducts,recheckStoreProducts,refreshCheckoutProducts,recordCartSaleConflict,updateCart,setCartWeight,acknowledgeCartProduct,retryCartProduct,beginCheckout,loadWards,refreshResource}),
    [cartReady,accountSessionKey,storeAvailability,data,visibleUI,patch,navigate,call,act,toast,copyToClipboard,addCart,cacheStoreProducts,recheckStoreProducts,refreshCheckoutProducts,recordCartSaleConflict,updateCart,setCartWeight,acknowledgeCartProduct,retryCartProduct,beginCheckout,loadWards,refreshResource]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
