import {STORE_MAX_LINE_QUANTITY,storeQuantityCap} from "../store/store-limits";
import {isStoreSaleMode} from "../store/store-quantity";
import {isPendingCartWeightDraft,type StoreCart,type StoreCartWeightDraft,type StoreCartWeightDrafts,type StoredCartState} from "../store/cart-checkout";
import {isStoreSaleConfigurationFingerprint} from "../store/store-contract";

const LEGACY_CART_STORAGE_KEY="nfv-cart-v1";
export const CART_STORAGE_KEY="nfv-cart-v2";
export const CART_PRODUCT_STORAGE_KEY="nfv-cart-products-v1";
const BLOCKED_STORE_STORAGE_KEY="nfv-store-blocked-v1";
const CART_PRODUCT_ID=/^[A-Za-z0-9_-]{1,100}$/;

type CartStorage=Pick<Storage,"getItem"|"setItem"|"removeItem">;

function isRecord(value:unknown):value is Record<string,unknown>{
 return !!value&&typeof value==="object"&&!Array.isArray(value);
}

export function parseStoredCart(value:unknown,legacy=false):StoreCart{
 if(!isRecord(value))return {};
 const entries=Object.entries(value).flatMap(([id,row])=>{
  if(!CART_PRODUCT_ID.test(id))return [];
  if(legacy){
   if(typeof row!=="number"||!Number.isInteger(row)||row<=0)return [];
   return [[id,{saleMode:"unit" as const,quantity:Math.min(STORE_MAX_LINE_QUANTITY,row)}] as const];
  }
  if(!isRecord(row)||!isStoreSaleMode(row.saleMode)||typeof row.quantity!=="number"||
     !Number.isSafeInteger(row.quantity)||row.quantity<=0||row.quantity>storeQuantityCap(row.saleMode))return [];
  const review=row.saleConfigurationReview;
  const saleConfigurationReview=isRecord(review)&&review.kind==="sale_mode_changed"?{kind:"sale_mode_changed" as const}
   :isRecord(review)&&review.kind==="sale_configuration_changed"
    ?{kind:"sale_configuration_changed" as const,...(isStoreSaleConfigurationFingerprint(review.fingerprint)?{fingerprint:review.fingerprint}:{})}:undefined;
  return [[id,{
   saleMode:row.saleMode,quantity:row.quantity,
   ...(isStoreSaleConfigurationFingerprint(row.saleConfigurationFingerprint)?{saleConfigurationFingerprint:row.saleConfigurationFingerprint}:{}),
   ...(saleConfigurationReview?{saleConfigurationReview}:{}),
  }] as const];
 });
 return Object.fromEntries(entries);
}

function pendingWeightDraft(value:unknown,quantity:number){
 if(!isRecord(value)||typeof value.value!=="string"||(value.locale!=="vi"&&value.locale!=="en"))return null;
 const draft:StoreCartWeightDraft={value:value.value.slice(0,128),locale:value.locale};
 return isPendingCartWeightDraft(draft,quantity)?draft:null;
}

export function loadCart(storage:CartStorage):StoredCartState{
 try{
  const current=storage.getItem(CART_STORAGE_KEY);
  if(current!==null){
   const raw:unknown=JSON.parse(current),cart=parseStoredCart(raw),cartWeightDrafts:StoreCartWeightDrafts={};
   if(isRecord(raw))for(const [id,line] of Object.entries(cart)){
    const row=raw[id];
    if(line.saleMode!=="weight"||!isRecord(row))continue;
    const draft=pendingWeightDraft(row.weightDraft,line.quantity);
    if(draft)cartWeightDrafts[id]=draft;
   }
   return {cart,cartWeightDrafts};
  }
  const legacy=storage.getItem(LEGACY_CART_STORAGE_KEY);
  return {cart:legacy===null?{}:parseStoredCart(JSON.parse(legacy),true),cartWeightDrafts:{}};
 }catch{return {cart:{},cartWeightDrafts:{}};}
}

export function saveCart(storage:CartStorage,cart:StoreCart,cartWeightDrafts:StoreCartWeightDrafts):void{
 try{
  // Keep the committed quantity and its pending edit in the same write.
  const rows=Object.entries(parseStoredCart(cart)).map(([id,line])=>{
   const draft=line.saleMode==="weight"?pendingWeightDraft(cartWeightDrafts[id],line.quantity):null;
   return [id,draft?{...line,weightDraft:draft}:line] as const;
  });
  // An empty v2 record prevents a cleared basket from falling back to the old one.
  storage.setItem(CART_STORAGE_KEY,JSON.stringify(Object.fromEntries(rows)));
 }catch{
  // Storage may be unavailable in hardened/private browser contexts.
 }
}

export function loadCartProducts(storage:CartStorage):Record<string,unknown>{
 try{const value=JSON.parse(storage.getItem(CART_PRODUCT_STORAGE_KEY)??"{}");return value&&typeof value==="object"&&!Array.isArray(value)?value:{}}catch{return {}}
}
export function saveCartProducts(storage:CartStorage,products:Record<string,unknown>):void{
 try{if(Object.keys(products).length)storage.setItem(CART_PRODUCT_STORAGE_KEY,JSON.stringify(products));else storage.removeItem(CART_PRODUCT_STORAGE_KEY)}catch{}
}

function blockedStoreProducts(value:unknown):Record<string,0|null>{
  if(!value||typeof value!=="object"||Array.isArray(value))return {};
  return Object.fromEntries(Object.entries(value).filter(([id,stock])=>CART_PRODUCT_ID.test(id)&&(stock===0||stock===null)));
}

export function loadBlockedStoreProducts(storage:CartStorage):Record<string,0|null>{
  try{return blockedStoreProducts(JSON.parse(storage.getItem(BLOCKED_STORE_STORAGE_KEY)??"{}"))}catch{return {}}
}

export function saveBlockedStoreProducts(storage:CartStorage,availability:Record<string,number|null|undefined>):void{
  try{
    const blocked=blockedStoreProducts(availability);
    if(Object.keys(blocked).length)storage.setItem(BLOCKED_STORE_STORAGE_KEY,JSON.stringify(blocked));
    else storage.removeItem(BLOCKED_STORE_STORAGE_KEY);
  }catch{}
}
