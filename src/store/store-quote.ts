import {csaHundredths} from "../lib/csa-units.ts";
import type {StoreLocale,StoreProductCard} from "./store-model";
import type {StoreCheckoutQuote,StoreCheckoutExpectedLine} from "./store-order-model";
import {normalizeOrderNote} from "./store-limits";
import {storeLineSubtotalExactVnd,storePriceBasis} from "./store-quantity";

export type StoreQuotaAvailability={productId:string;availableUnits:number};
export type StoreQuoteLine={product:StoreProductCard;quantity:number;useQuota:boolean;quotaQuantity:number;quotaUnits:number;cashQuantity:number;cashSubtotalVnd:number};
export type StoreQuote={lines:StoreQuoteLine[];goodsValueVnd:bigint;quotaValueVnd:number;cashSubtotalVnd:number};

export function buildStoreQuote(input:{products:StoreProductCard[];quantities:Record<string,number>;useQuota:Record<string,boolean>;quota:StoreQuotaAvailability[];hasActiveCsa:boolean}):StoreQuote{
 const balances=new Map(input.quota.map(item=>[item.productId,csaHundredths(item.availableUnits)]));
 let cashSubtotalVnd=BigInt(0),quotaValueVnd=BigInt(0);
 const lines=input.products.flatMap(product=>{
  const quantity=input.quantities[product.id]??0;
  if(!Number.isSafeInteger(quantity)||quantity<=0)return [];
  const mode=product.sale_mode??"unit";
  const group=mode==="weight"?null:product.csa_quota_group,useQuota=!!input.useQuota[product.id]&&!!group&&input.hasActiveCsa;
  const available=group?balances.get(group.id)??0:0;
  const cost=group?csaHundredths(group.cost):0;
  if(group&&cost===0)throw Error("invalid_response");
  const quotaQuantity=useQuota&&group?Math.min(quantity,Math.floor(available/cost)):0;
  const quotaHundredths=quotaQuantity*cost;
  if(group&&quotaQuantity)balances.set(group.id,available-quotaHundredths);
  const cashQuantity=quantity-quotaQuantity,cashSubtotal=storeLineSubtotalExactVnd(mode,cashQuantity,product.retail_price_vnd);
  cashSubtotalVnd+=cashSubtotal;
  quotaValueVnd+=BigInt(quotaQuantity)*BigInt(product.retail_price_vnd);
  return [{product,quantity,useQuota,quotaQuantity,quotaUnits:quotaHundredths/100,cashQuantity,cashSubtotalVnd:Number(cashSubtotal)}];
 });
 return {lines,goodsValueVnd:cashSubtotalVnd+quotaValueVnd,quotaValueVnd:Number(quotaValueVnd),cashSubtotalVnd:Number(cashSubtotalVnd)};
}

type GuestAddress={recipient_name:string;phone_number:string;province_code:string;ward_code:string;address:string};
export function checkoutPayload(input:{quote:StoreCheckoutQuote;locale:StoreLocale;idempotencyKey:string;guest?:GuestAddress;customerNote?:string;coinsUsed?:number}){
 const q=input.quote,note=normalizeOrderNote(input.customerNote??"");
 if(input.guest?(q.shippingAddressUpdatedAt||q.shippingAddressVersion):(!q.shippingAddressUpdatedAt||!q.shippingAddressVersion))throw Error("invalid_checkout_intent");
 return {idempotency_key:input.idempotencyKey,locale:input.locale,delivery_date:q.deliveryDate,
  lines:q.lines.map((line):StoreCheckoutExpectedLine=>({
   product_id:line.product_id,...(line.sale_mode?{sale_mode:line.sale_mode}:{}),quantity:line.quantity,use_quota:line.use_quota,
   expected_unit_price_vnd:line.expected_unit_price_vnd,expected_available_quantity:line.expected_available_quantity,
   expected_quota_quantity:line.expected_quota_quantity,
   ...(line.expected_sale_configuration_fingerprint!==undefined?{expected_sale_configuration_fingerprint:line.expected_sale_configuration_fingerprint}:{}),
  })),expected_shipping_fee_vnd:q.shippingFeeVnd,expected_total_vnd:q.totalVnd,...(q.couponCode?{coupon_code:q.couponCode}:{}),
  ...(q.shippingAddressUpdatedAt?{shipping_address_updated_at:q.shippingAddressUpdatedAt}:{}),...(input.guest?{guest:input.guest}:{}),
  ...(q.shippingAddressVersion?{shipping_address_version:q.shippingAddressVersion}:{}),...(note?{customer_note:note}:{}),
  // Absent when the buyer uses none.
  ...(input.coinsUsed?{expected_coins_used:input.coinsUsed}:{}),};
}

// Compare the values the buyer reviewed, not only the final total.
export function matchesCheckoutEstimate(server:StoreCheckoutQuote,input:{quote:StoreQuote;deliveryDate:string;shippingFeeVnd:number;discountVnd:number;totalVnd:number}){
 return server.deliveryDate===input.deliveryDate&&server.subtotalVnd===input.quote.cashSubtotalVnd&&server.shippingFeeVnd===input.shippingFeeVnd&&server.discountVnd===input.discountVnd&&server.totalVnd===input.totalVnd&&server.lines.length===input.quote.lines.length&&server.lines.every(line=>{
  const shown=input.quote.lines.find(item=>item.product.id.toLowerCase()===line.product_id);
  const mode=shown?.product.sale_mode??"unit";
  return !!shown&&line.expected_sale_configuration_fingerprint===shown.product.sale_configuration_fingerprint&&
    (line.sale_mode??"unit")===mode&&(line.price_basis_quantity??1)===storePriceBasis(mode)&&
    line.cash_subtotal_vnd===shown.cashSubtotalVnd&&line.quantity===shown.quantity&&line.use_quota===shown.useQuota&&line.expected_unit_price_vnd===shown.product.retail_price_vnd&&line.expected_available_quantity===shown.product.available_quantity&&line.expected_quota_quantity===shown.quotaQuantity;
 });
}
