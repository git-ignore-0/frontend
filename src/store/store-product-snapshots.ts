import type {StoreProductCard} from "./store-model";
import {sameStorePurchaseFields} from "./store-limits";

import type {StoreCart} from "./cart-checkout";

export type StoreProductSnapshot=StoreProductCard&{catalogSlug?:string};

/** Keep cart snapshots and verified purchase fields until the next detail check. */
export function mergeStoreProductSnapshots(current:Record<string,StoreProductSnapshot>,products:StoreProductCard[],cart:StoreCart,verifiedAvailability:Record<string,number|null|undefined>={}){
 const next={...current};
 for(const product of products){
  const cached=next[product.id];
  if(cached&&(cart[product.id]||
    (typeof verifiedAvailability[product.id]==="number"&&!sameStorePurchaseFields(cached,product)))){
   if(cached.slug!==product.slug&&cached.catalogSlug!==product.slug)next[product.id]={...cached,catalogSlug:product.slug};
   continue;
  }
  next[product.id]=product;
 }
 return next;
}
