import {isStoreDeliveryDate} from "./store-delivery.ts";
import {parseCsaRound,parseCsaSelection,type CsaRound,type CsaSelection} from "../account/csa-rounds-model.ts";
import {csaHundredths} from "../lib/csa-units.ts";
import type {StoreLocale} from "./store-model";
import {isStoreSaleConfigurationFingerprint,type StoreCommerceVersion,type StoreSaleConfigurationVersion} from "./store-contract";
import {storeQuantityCap,STORE_MAX_ORDER_LINES} from "./store-limits";
import {isStoreSaleMode,storeLineSubtotalVnd,storePriceBasis,type StoreSaleMode} from "./store-quantity";

export const STORE_ORDER_STATUSES=["pending_review","preparing","pending_delivery","shipping","delivered","completed","cancelled","returned"] as const;
export type StoreOrderStatus=(typeof STORE_ORDER_STATUSES)[number];
export type StorePaymentStatus="not_required"|"unconfirmed"|"received"|"refunded";
/** Where to pay while money is due; Core sends it for every viewer and omits it once paid. */
export type StorePaymentQr={bankBin:string;bankName:string;accountNumber:string;accountName:string;amountVnd:number;transferContent:string;qr:{acqId:string;accountNo:string;accountName:string;amount:number;addInfo:string}};
export type StoreOrderSource="customer"|"admin"|"csa_round";
export type StoreOrderLine={orderedQuantity:number;orderedQuotaQuantity:number;orderedCashQuantity:number;orderedCashSubtotalVnd:number;saleMode?:StoreSaleMode;priceBasisQuantity?:1|1000;id:string;productId:string;imageUrl?:string|null;sku:string;name:string;unitSize:string;unitLabel:string;unitPriceVnd:number;quantity:number;quotaGroupId:string|null;quotaCost:number;quotaQuantity:number;quotaUnits:number;cashQuantity:number;cashSubtotalVnd:number};
export type StorePaymentMethod="bank_transfer"|"cash"|"coins";
type CouponTerms={type:"percent";percent:number}|{type:"fixed";amountVnd:string};
/** Sent to the buyer only; guests and share links never see a return request. */
export type StoreReturnRequest={status:"pending"|"approved"|"rejected";reason:string;createdAt:string;rejectionReason:string|null;decidedAt:string|null;refundVnd:number;
 /** The part of the refund given as xu. */
 refundCoins:number;
 /** Nothing is requested when the shop records the return itself. The rest is null until the shop decides. */
 lines:{lineId:string;requestedQuantity:number;approvedQuantity:number|null;refundVnd:number|null}[]};
export type StoreOrder={
 /** Some products came back; the order stays completed. */
 partiallyReturned:boolean;returnRequest:StoreReturnRequest|null;paymentQr:StorePaymentQr|null;source:StoreOrderSource;allowedActions:string[];orderedSubtotalVnd:number;orderedTotalVnd:number;confirmedAt:string|null;preparedAt:string|null;shippingAt:string|null;paymentMethod:StorePaymentMethod|null;placedAt:string;csa?:{round:CsaRound;selection:CsaSelection};canBuyAgain:boolean;id:string;referenceCode:string;paymentReceivedAt:string|null;paymentReceivedBy:string|null;cancelledBy:string|null;deliveredBy:string|null;status:StoreOrderStatus;paymentStatus:StorePaymentStatus;locale:StoreLocale;lines:StoreOrderLine[];shippingAddress:{recipientName:string;phoneNumber:string;provinceCode:string;wardCode:string;address:string};subtotalVnd:number;couponCode:string|null;couponTerms:CouponTerms|null;discountVnd:number;orderedDiscountVnd:number;shippingFeeVnd:number;shippingDiscountReason:string|null;deliveryDate:string|null;totalVnd:number;
 /** The part of the total paid with xu; kept after a cancellation, which gives it back. */
 coinsUsed:number;
 /** What is left to pay in money. */
 amountDueVnd:number;serverTime:string;deliveredAt:string|null;cancelledAt:string|null;returnedAt:string|null;cancellationReason:string|null;reconciliationNote:string;customerNote:string;createdAt:string;updatedAt:string};
type R=Record<string,unknown>;const rec=(v:unknown):R=>{if(!v||typeof v!=="object"||Array.isArray(v))throw Error("invalid_response");return v as R};
const list=(v:unknown):unknown[]=>{if(!Array.isArray(v))throw Error("invalid_response");return v};const str=(v:unknown)=>{if(typeof v!=="string")throw Error("invalid_response");return v};const pos=(v:unknown)=>{const n=typeof v==="string"&&/^\d+$/.test(v)?Number(v):v;if(!Number.isSafeInteger(n)||Number(n)<0)throw Error("invalid_response");return Number(n)};const nullable=(v:unknown)=>v===null?null:str(v);
const stamp=(v:unknown)=>{const value=nullable(v);if(value!==null&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(`${value.slice(0,10)}T12:00:00Z`).toISOString().slice(0,10)!==value.slice(0,10)))throw Error("invalid_response");return value};
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function storeOrderUuid(value:unknown):string {
 const id=str(value);
 if(!uuidPattern.test(id))throw Error("invalid_response");
 return id.toLowerCase();
}
const actor=(value:unknown)=>value===null?null:storeOrderUuid(value);
// Older snapshots may have only the code. Never infer the rate from a capped discount.
function parseCouponTerms(coupon:unknown):CouponTerms|null{
 if(coupon==null)return null;
 const {discount_type:type,discount_value:value}=rec(coupon);
 if(typeof value!=="string")return null;
 if(type==="percent"&&/^\d+(?:\.\d{1,2})?$/.test(value)){
  const percent=Number(value);
  return percent>0&&percent<=100?{type,percent}:null;
 }
 if(type==="fixed"&&/^\d+(?:\.0{1,2})?$/.test(value)){
  const amountVnd=value.split(".")[0];
  return BigInt(amountVnd)>0?{type,amountVnd}:null;
 }
 return null;
}

// Core sends the code and its amounts together; a discount without a code, or above the goods, is not one of its answers.
function parseDiscount(coupon:unknown,amounts:unknown[],subtotals:number[]){
 const couponCode=coupon===undefined||coupon===null?null:nonempty(rec(coupon).code);
 const discounts=amounts.map(value=>{
  if(value===undefined&&couponCode===null)return 0;
  if(typeof value!=="string")throw Error("invalid_response");
  return pos(value);
 });
 if(discounts.some((discount,index)=>discount>subtotals[index]||(couponCode===null&&discount!==0)))throw Error("invalid_response");
 return {couponCode,discounts};
}

function parseLineSale(row:R,version:StoreCommerceVersion){
 if(version===1){
  if(row.sale_mode!==undefined||row.price_basis_quantity!==undefined)throw Error("invalid_response");
  return null;
 }
 const mode=row.sale_mode;
 if(!isStoreSaleMode(mode)||row.price_basis_quantity!==storePriceBasis(mode))throw Error("invalid_response");
 return {saleMode:mode,priceBasisQuantity:storePriceBasis(mode)};
}

function parseOrderLine(value:unknown,version:StoreCommerceVersion):StoreOrderLine{
 const row=rec(value),quantity=integer(row.quantity),quotaQuantity=integer(row.quota_quantity),cashQuantity=integer(row.cash_quantity);
 const sale=parseLineSale(row,version),mode=sale?.saleMode??"unit";
 const unitPriceVnd=pos(row.unit_price_vnd),cashSubtotalVnd=pos(row.cash_subtotal_vnd);
 const quotaGroupId=actor(row.quota_group_id),quotaCost=csaHundredths(row.quota_cost),quotaUnits=csaHundredths(row.quota_units);
 // 0 marks a line removed while preparing; 0 ordered marks a Product added then.
 if(quotaQuantity+cashQuantity!==quantity||quotaUnits!==quotaCost*quotaQuantity||
    (!quotaGroupId&&quotaQuantity!==0)||
    (mode==="weight"&&(quotaGroupId!==null||quotaCost!==0||quotaQuantity!==0||quantity>storeQuantityCap(mode)))||
    cashSubtotalVnd!==storeLineSubtotalVnd(mode,cashQuantity,unitPriceVnd))throw Error("invalid_response");
 const unitSize=str(row.unit_size);
 if(!/^\d+\.\d{3}$/.test(unitSize))throw Error("invalid_response");
 const orderedQuantity=integer(row.ordered_quantity),orderedQuotaQuantity=integer(row.ordered_quota_quantity),orderedCashQuantity=integer(row.ordered_cash_quantity),orderedCashSubtotalVnd=pos(row.ordered_cash_subtotal_vnd);
 // Preparation may give more or less than ordered, so only the ordered split is checked.
 if(orderedQuotaQuantity+orderedCashQuantity!==orderedQuantity||
    orderedCashSubtotalVnd!==storeLineSubtotalVnd(mode,orderedCashQuantity,unitPriceVnd))throw Error("invalid_response");
 return {...sale,orderedQuantity,orderedQuotaQuantity,orderedCashQuantity,orderedCashSubtotalVnd,id:storeOrderUuid(row.id),productId:storeOrderUuid(row.product_id),
   imageUrl:typeof row.image_url==="string"&&/^https?:\/\//i.test(row.image_url)?row.image_url:null,
   sku:nonempty(row.sku),name:nonempty(row.name),unitSize,unitLabel:nonempty(row.unit_label),
   unitPriceVnd,quantity,quotaGroupId,quotaCost:quotaCost/100,quotaQuantity,quotaUnits:quotaUnits/100,cashQuantity,cashSubtotalVnd};
}

function parsePaymentQr(value:unknown,paymentStatus:StorePaymentStatus,amountDueVnd:number):StorePaymentQr|null{
 if(value===undefined||value===null)return null;
 if(paymentStatus!=="unconfirmed")throw Error("invalid_response");
 const q=rec(value),payload=rec(q.qr_payload),amountVnd=integer(q.amount_vnd);
 const qr={acqId:nonempty(payload.acqId),accountNo:nonempty(payload.accountNo),accountName:nonempty(payload.accountName),amount:integer(payload.amount),addInfo:nonempty(payload.addInfo)};
 if(amountVnd!==amountDueVnd||qr.amount!==amountVnd)throw Error("invalid_response");
 return {bankBin:nonempty(q.bank_bin),bankName:nonempty(q.bank_name),accountNumber:nonempty(q.account_number),accountName:nonempty(q.account_name),amountVnd,transferContent:nonempty(q.transfer_content),qr};
}

function parseReturnRequest(value:unknown):StoreReturnRequest|null{
 if(value===undefined||value===null)return null;
 const row=rec(value),status=row.status;
 if(status!=="pending"&&status!=="approved"&&status!=="rejected")throw Error("invalid_response");
 return {status,reason:str(row.reason),createdAt:previewTimestamp(row.created_at),rejectionReason:nullable(row.rejection_reason),decidedAt:stamp(row.decided_at),refundVnd:pos(row.refund_vnd),
  // Core before returns of single products sends neither.
  refundCoins:row.refund_coins===undefined?0:pos(row.refund_coins),
  lines:row.lines===undefined?[]:list(row.lines).map(value=>{
   const line=rec(value),optional=(amount:unknown)=>amount===null?null:pos(amount);
   return {lineId:storeOrderUuid(line.line_id),requestedQuantity:pos(line.requested_quantity),approvedQuantity:optional(line.approved_quantity),refundVnd:optional(line.refund_vnd)};
  })};
}

// Core before xu could pay for an order sends neither.
function parseCoinsUsed(coins:unknown,due:unknown,totalVnd:number){
 if(coins===undefined&&due===undefined)return {coinsUsed:0,amountDueVnd:totalVnd};
 const coinsUsed=pos(coins),amountDueVnd=pos(due);
 if(coinsUsed+amountDueVnd!==totalVnd)throw Error("invalid_response");
 return {coinsUsed,amountDueVnd};
}

export function parseStoreOrder(value:unknown,version:StoreCommerceVersion=1):StoreOrder{const v=rec(value),id=storeOrderUuid(v.id),address=rec(v.shipping_address);if(!Array.isArray(v.lines))throw Error("invalid_response");
 const status=str(v.status) as StoreOrderStatus,paymentStatus=str(v.payment_status) as StorePaymentStatus;if(!(STORE_ORDER_STATUSES as readonly string[]).includes(status)||!["not_required","unconfirmed","received","refunded"].includes(paymentStatus))throw Error("invalid_response");
 const locale=v.locale;if(locale!=="vi"&&locale!=="en")throw Error("invalid_response");
 const csa=v.csa==null?undefined:(()=>{const data=rec(v.csa),round=parseCsaRound(data.round),selection=parseCsaSelection(data.selection);if(selection.roundId!==round.id||selection.orderId!==id)throw Error("invalid_response");return {round,selection}})();
 const deliveryDate=v.delivery_date??null;
 if(deliveryDate!==null&&!isStoreDeliveryDate(deliveryDate))throw Error("invalid_response");
 const source=v.source;
 if(source!=="customer"&&source!=="admin"&&source!=="csa_round")throw Error("invalid_response");
 if(!Array.isArray(v.allowed_actions)||v.allowed_actions.some(action=>typeof action!=="string"))throw Error("invalid_response");
 const paymentMethod=v.payment_method;
 if(paymentMethod!==null&&paymentMethod!=="bank_transfer"&&paymentMethod!=="cash"&&paymentMethod!=="coins")throw Error("invalid_response");
 const placedAt=previewTimestamp(v.placed_at);
 const lines=v.lines.map(line=>parseOrderLine(line,version));
 if(csa&&lines.some(line=>line.saleMode==="weight"))throw Error("invalid_response");
 if(new Set(lines.map(line=>line.id)).size!==lines.length||new Set(lines.map(line=>line.productId)).size!==lines.length)
   throw Error("invalid_response");
 const subtotalVnd=pos(v.subtotal_vnd),orderedSubtotalVnd=pos(v.ordered_subtotal_vnd);
 const shippingFeeVnd=pos(v.shipping_fee_vnd),totalVnd=pos(v.total_vnd),orderedTotalVnd=pos(v.ordered_total_vnd);
 const {couponCode,discounts:[discountVnd,orderedDiscountVnd]}=parseDiscount(v.coupon,[v.discount_amount_vnd,v.ordered_discount_amount_vnd],[subtotalVnd,orderedSubtotalVnd]);
 if(totalVnd-shippingFeeVnd!==subtotalVnd-discountVnd||orderedTotalVnd-shippingFeeVnd!==orderedSubtotalVnd-orderedDiscountVnd||
    lines.reduce((sum,line)=>sum+line.cashSubtotalVnd,0)!==subtotalVnd||
    lines.reduce((sum,line)=>sum+line.orderedCashSubtotalVnd,0)!==orderedSubtotalVnd)throw Error("invalid_response");
 const {coinsUsed,amountDueVnd}=parseCoinsUsed(v.coins_used,v.amount_due_vnd,totalVnd);
 return {partiallyReturned:v.partially_returned===true,returnRequest:parseReturnRequest(v.return_request),paymentQr:parsePaymentQr(v.payment_qr,paymentStatus,amountDueVnd),...(csa?{csa}:{}),canBuyAgain:!csa&&v.can_buy_again===true,source,allowedActions:v.allowed_actions as string[],orderedSubtotalVnd,orderedTotalVnd,confirmedAt:stamp(v.confirmed_at),preparedAt:stamp(v.prepared_at),shippingAt:stamp(v.shipping_at),paymentMethod,placedAt,id,referenceCode:nonempty(v.reference_code),paymentReceivedAt:stamp(v.payment_received_at),paymentReceivedBy:actor(v.payment_received_by),cancelledBy:actor(v.cancelled_by),deliveredBy:actor(v.delivered_by),status,paymentStatus,locale,lines,shippingAddress:{recipientName:str(address.recipient_name),phoneNumber:str(address.phone_number),provinceCode:str(address.province_code),wardCode:str(address.ward_code),address:str(address.address)},subtotalVnd,couponCode,couponTerms:parseCouponTerms(v.coupon),discountVnd,orderedDiscountVnd,shippingFeeVnd,shippingDiscountReason:nullable(v.shipping_discount_reason),deliveryDate,totalVnd,coinsUsed,amountDueVnd,serverTime:previewTimestamp(v.server_time),deliveredAt:stamp(v.delivered_at),cancelledAt:stamp(v.cancelled_at),returnedAt:v.returned_at===undefined?null:stamp(v.returned_at),cancellationReason:nullable(v.cancellation_reason),reconciliationNote:str(v.reconciliation_note),customerNote:v.customer_note===undefined?"":str(v.customer_note),createdAt:previewTimestamp(v.created_at),updatedAt:previewTimestamp(v.updated_at)};
}

export type StoreCheckoutExpectedLine={sale_mode?:StoreSaleMode;product_id:string;quantity:number;use_quota:boolean;expected_unit_price_vnd:number;expected_available_quantity:number;expected_quota_quantity:number;expected_sale_configuration_fingerprint?:string};
export type StoreQuoteLine=StoreCheckoutExpectedLine&{price_basis_quantity?:1|1000;cash_subtotal_vnd:number};
export type StoreCheckoutQuote={couponCode:string|null;discountVnd:number;subtotalVnd:number;shippingFeeVnd:number;totalVnd:number;deliveryDate:string;shippingDiscountReason:"csa_companion_delivery"|null;shippingAddressUpdatedAt:string|null;shippingAddressVersion?:string;lines:StoreQuoteLine[]};
/** Parsed quotes have a canonical shape; include date/token even when the displayed money is equal. */
export function sameStoreCheckoutQuote(previous:StoreCheckoutQuote,next:StoreCheckoutQuote){
 return JSON.stringify(previous)===JSON.stringify(next);
}
const integer=(v:unknown)=>{if(typeof v!=="number")throw Error("invalid_response");return pos(v)};
const nonempty=(v:unknown)=>{const value=str(v);if(!value.trim())throw Error("invalid_response");return value};
const previewTimestamp=(v:unknown)=>{const value=str(v);stamp(value);return value};
export function parseStoreCheckoutQuote(value:unknown,version:StoreCommerceVersion=1,saleConfigurationVersion?:StoreSaleConfigurationVersion):StoreCheckoutQuote{
 const v=rec(value);
 if(saleConfigurationVersion!==undefined&&version!==2)throw Error("invalid_response");
 if(!Array.isArray(v.lines)||!v.lines.length||v.lines.length>STORE_MAX_ORDER_LINES)throw Error("invalid_response");
 if(!isStoreDeliveryDate(v.delivery_date)||![null,"csa_companion_delivery"].includes(v.shipping_discount_reason as string|null))throw Error("invalid_response");
 const addressVersion=v.shipping_address_version??undefined;
 if(addressVersion!==undefined&&(typeof addressVersion!=="string"||!/^[a-f0-9]{64}$/.test(addressVersion)||!v.shipping_address_updated_at))throw Error("invalid_response");
 const money=(value:unknown)=>{if(typeof value!=="string"||!/^\d+$/.test(value))throw Error("invalid_response");return pos(value)};
 const subtotal=money(v.subtotal_vnd);
 const {couponCode,discounts:[discountVnd]}=parseDiscount(v.coupon,[v.discount_amount_vnd],[subtotal]);
 const result={couponCode,discountVnd,deliveryDate:v.delivery_date,shippingDiscountReason:v.shipping_discount_reason as "csa_companion_delivery"|null,subtotalVnd:subtotal,shippingFeeVnd:money(v.shipping_fee_vnd),totalVnd:money(v.total_vnd),shippingAddressUpdatedAt:v.shipping_address_updated_at===null?null:previewTimestamp(v.shipping_address_updated_at),lines:v.lines.map(row=>{
  const l=rec(row),quantity=integer(l.quantity),quota=integer(l.expected_quota_quantity),price=integer(l.expected_unit_price_vnd);
  const sale=parseLineSale(l,version),mode=sale?.saleMode??"unit";
  const fingerprint=l.expected_sale_configuration_fingerprint;
  if(saleConfigurationVersion===undefined?fingerprint!==undefined:!isStoreSaleConfigurationFingerprint(fingerprint))throw Error("invalid_response");
  if(quantity<1||quantity>storeQuantityCap(mode)||quota>quantity||price<1||typeof l.use_quota!=="boolean"||
     (!l.use_quota&&quota!==0)||(mode==="weight"&&l.use_quota))throw Error("invalid_response");
  const subtotal=storeLineSubtotalVnd(mode,quantity-quota,price);
  if(!Number.isSafeInteger(subtotal)||(sale?money(l.cash_subtotal_vnd)!==subtotal:l.cash_subtotal_vnd!==undefined))
    throw Error("invalid_response");
  return {...(sale?{sale_mode:mode,price_basis_quantity:sale.priceBasisQuantity}:{}),...(typeof fingerprint==="string"?{expected_sale_configuration_fingerprint:fingerprint}:{}),product_id:storeOrderUuid(l.product_id),quantity,use_quota:l.use_quota,expected_unit_price_vnd:price,expected_available_quantity:integer(l.expected_available_quantity),expected_quota_quantity:quota,cash_subtotal_vnd:subtotal};
 })};
 const {lines,subtotalVnd,shippingFeeVnd,totalVnd}=result;
 if(new Set(lines.map(line=>line.product_id)).size!==lines.length||
    totalVnd-shippingFeeVnd!==subtotalVnd-discountVnd||
    lines.reduce((sum,line)=>sum+line.cash_subtotal_vnd,0)!==subtotalVnd)throw Error("invalid_response");
 return {...result,...(addressVersion?{shippingAddressVersion:addressVersion}:{})};
}
