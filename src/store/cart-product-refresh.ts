import {parseStoreProductDetail,type StoreLocale,type StoreProductCard} from "./store-model";
import type {StoreProductSnapshot} from "./store-product-snapshots";

import {storeCommerceHeaders,type StoreCommerceVersion} from "./store-contract";
import {sameStorePurchaseFields} from "./store-limits";

export type CartProductRefreshState="loading"|"error"|"unavailable";
export type CartProductNotice="price_changed"|"stock_changed"|undefined;

type RefreshInput={id:string;cached:StoreProductSnapshot;locale:StoreLocale};
type RefreshOptions={
  fetcher?:typeof fetch;
  version?:StoreCommerceVersion;
  onState:(id:string,state:CartProductRefreshState,confirmWithRequote?:boolean)=>void;
  onReady:(id:string,product:StoreProductCard,notice:CartProductNotice)=>void;
};

export async function verifyCartProduct(
  {id,cached,locale}:RefreshInput,
  {isCurrent,fetcher=fetch,signal,version=1}:{isCurrent:()=>boolean;fetcher?:typeof fetch;signal?:AbortSignal;version?:StoreCommerceVersion},
):Promise<StoreProductCard|"error"|"unavailable"|null>{
  const slugs=cached.catalogSlug&&cached.catalogSlug!==cached.slug?[cached.catalogSlug,cached.slug]:[cached.slug];
  let failed=false;
  for(const slug of slugs){
    try{
      const response=await fetcher(`/api/store/products/${encodeURIComponent(slug)}?locale=${locale}&retry=1`,{cache:"no-store",signal,headers:storeCommerceHeaders(version)});
      if(!isCurrent())return null;
      if(response.status===404)continue;
      if(!response.ok)throw Error("refresh_failed");
      const product=parseStoreProductDetail(await response.json(),{slug,locale},version);
      if(!isCurrent())return null;
      if(product.id===id)return product;
    }catch(error){
      const aborted=signal&&!!error&&typeof error==="object"&&"name" in error&&error.name==="AbortError";
      if(!isCurrent()||aborted)return null;
      failed=true;
    }
  }
  return failed?"error":"unavailable";
}

export function createCartProductRefreshCoordinator({fetcher=fetch,version=1,onState,onReady}:RefreshOptions){
  type Request={locale:StoreLocale;cached:StoreProductSnapshot;controller:AbortController;isCurrentRequote?:()=>boolean;showsLineLoading:boolean};
  const active=new Map<string,Request>();
  const current=(id:string,value:Request)=>active.get(id)===value;

  return {
    async refresh({id,cached,locale}:RefreshInput,{reusePending=false,isCurrentRequote}:{reusePending?:boolean;isCurrentRequote?:()=>boolean}={}){
      const pending=active.get(id);
      if(reusePending&&!pending?.isCurrentRequote&&pending?.locale===locale
        &&pending.cached.slug===cached.slug
        &&pending.cached.catalogSlug===cached.catalogSlug
        &&sameStorePurchaseFields(pending.cached,cached))return null;
      pending?.controller.abort();
      // Requote already shows progress and retry for the whole checkout. A row that
      // was loading before the requote still needs its own terminal status.
      const showsLineLoading=!isCurrentRequote||!!pending?.showsLineLoading;
      const request={locale,cached,controller:new AbortController(),isCurrentRequote,showsLineLoading};
      active.set(id,request);
      if(showsLineLoading)onState(id,"loading");
      try{
        const checkoutCurrent=()=>!isCurrentRequote||isCurrentRequote();
        const result=await verifyCartProduct({id,cached,locale},{fetcher,version,signal:request.controller.signal,isCurrent:()=>current(id,request)&&checkoutCurrent()});
        if(!current(id,request))return null;
        if(!result||!checkoutCurrent()){
          if(showsLineLoading)onState(id,"error");
          return null;
        }
        const confirmWithRequote=!!isCurrentRequote;
        if(typeof result==="string"){
          if(result==="unavailable"||showsLineLoading)onState(id,result,confirmWithRequote);
          return result;
        }
        const notice=confirmWithRequote?undefined:cached.retail_price_vnd!==result.retail_price_vnd
          ? "price_changed"
          : !sameStorePurchaseFields(cached,result)
            ? "stock_changed"
            : undefined;
        onReady(id,result,notice);
        return "ready" as const;
      }finally{
        if(current(id,request))active.delete(id);
      }
    },
    cancel(id:string){active.get(id)?.controller.abort();active.delete(id)},
    cancelAll(){for(const request of active.values())request.controller.abort();active.clear()},
  };
}
