import {parseStoreWeightKg,type StoreSaleMode} from "./store-quantity";

type CartSaleConfigurationReview =
 | {kind:"sale_configuration_changed";fingerprint?:string}
 | {kind:"sale_mode_changed"};
export type StoreCartLine = {
 saleMode:StoreSaleMode;
 quantity:number;
 saleConfigurationFingerprint?:string;
 saleConfigurationReview?:CartSaleConfigurationReview;
};
export type CartProductNotice = "price_changed"|"stock_changed"|CartSaleConfigurationReview["kind"];
export type StoreCart = Record<string,StoreCartLine>;
export type StoreCartWeightDraft = {value:string;locale:"vi"|"en"};
export type StoreCartWeightDrafts = Record<string,StoreCartWeightDraft>;

export type StoredCartState = {
 cart: StoreCart;
 cartWeightDrafts: StoreCartWeightDrafts;
};

export type SaleConfigurationConflict={productId:string;kind:CartSaleConfigurationReview["kind"]};
/** A conflict is evidence about one of the submitted lines, never the entire basket. */
export function saleConfigurationConflict(error:{status?:number;code?:string;context?:{reason?:unknown;product_id?:unknown}},lines:ReadonlyArray<{product_id:string}>):SaleConfigurationConflict|null{
 const kind=error.context?.reason,id=error.context?.product_id;
 if(error.status!==409||error.code!=="store_requote_required"||(kind!=="sale_mode_changed"&&kind!=="sale_configuration_changed")||typeof id!=="string")return null;
 const line=lines.find(line=>line.product_id.toLowerCase()===id.toLowerCase());
 return line?{productId:line.product_id,kind}:null;
}

export function recordCartSaleConflict(cart:StoreCart,conflict:SaleConfigurationConflict,snapshot:StoreCart):StoreCart{
 const id=conflict.productId,line=cart[id];
 if(!line||line!==snapshot[id]||line.saleConfigurationReview?.kind==="sale_mode_changed")return cart;
 return {...cart,[id]:{...line,saleConfigurationReview:{kind:conflict.kind}}};
}

export function acknowledgeCartSaleConfiguration(line:StoreCart[string],fingerprint:string|undefined):StoreCart[string]{
 const review=line.saleConfigurationReview;
 if(!review||review.kind!=="sale_configuration_changed"||!fingerprint||review.fingerprint!==fingerprint)return line;
 const accepted={...line,saleConfigurationFingerprint:fingerprint};
 delete accepted.saleConfigurationReview;
 return accepted;
}

type CartState = StoredCartState & {
 applyCSA: Record<string,boolean>;
 cartProductNotice: Record<string,CartProductNotice>;
};

export function reviewCartSaleConfiguration(line:StoreCartLine,saleMode:StoreSaleMode,fingerprint?:string):StoreCartLine{
 const review=line.saleConfigurationReview;
 if(review?.kind==="sale_mode_changed")return line;
 if(line.saleMode!==saleMode)return {...line,saleConfigurationReview:{kind:"sale_mode_changed"}};
 if(!fingerprint||review?.fingerprint===fingerprint||(!review&&line.saleConfigurationFingerprint===fingerprint))return line;
 return {...line,saleConfigurationReview:{kind:"sale_configuration_changed",fingerprint}};
}

export function cartRequiresProductReselection(line:StoreCartLine|undefined,saleMode:StoreSaleMode){
 return !!line&&(line.saleMode!==saleMode||line.saleConfigurationReview?.kind==="sale_mode_changed");
}

/** Resolve the submitted basket against live quantities, including changes made during recovery. */
export function cartAfterCheckout(current:CartState,lines:ReadonlyArray<{product_id:string;quantity:number;sale_mode?:StoreSaleMode;expected_sale_configuration_fingerprint?:string}>):CartState{
 const cart={...current.cart},cartWeightDrafts={...current.cartWeightDrafts},applyCSA={...current.applyCSA},cartProductNotice={...current.cartProductNotice};
 for(const line of lines){
  const entry=cart[line.product_id];
  if(!entry||entry.saleMode!==(line.sale_mode??"unit")||
    (line.expected_sale_configuration_fingerprint!==undefined&&entry.saleConfigurationFingerprint!==line.expected_sale_configuration_fingerprint))continue;
  const remaining=entry.quantity-line.quantity;
  const draft=cartWeightDrafts[line.product_id];
  if(remaining<=0||entry.saleMode!=="weight"||!draft||!isPendingCartWeightDraft(draft,entry.quantity))delete cartWeightDrafts[line.product_id];
  if(remaining>0)cart[line.product_id]={...entry,quantity:remaining};
  else{delete cart[line.product_id];delete applyCSA[line.product_id];delete cartProductNotice[line.product_id]}
 }
 return {cart,cartWeightDrafts,applyCSA,cartProductNotice};
}

export function isPendingCartWeightDraft(draft:StoreCartWeightDraft,quantity:number){
 return parseStoreWeightKg(draft.value,draft.locale)!==quantity;
}

export function hasPendingCartWeightEdit(cart:StoreCart,drafts:StoreCartWeightDrafts){
 return Object.entries(drafts).some(([id,draft])=>{
  const line=cart[id];
  return line?.saleMode==="weight"&&isPendingCartWeightDraft(draft,line.quantity);
 });
}
