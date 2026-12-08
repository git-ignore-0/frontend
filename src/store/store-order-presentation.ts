import {formatStoreWeightKg,formatUnitSize} from "./store-format";
import {money} from "../lib/format";
import type {StoreOrder,StoreOrderLine,StoreOrderStatus} from "./store-order-model";
import type {StoreLocale} from "./store-model";

export type StoreOrderAddressNames={provinceName:string;wardName:string};

export const HISTORICAL_ORDER_DATES={
  vi:{delivery:"Ngày giao thực tế",recorded:"Ngày ghi nhận"},
  en:{delivery:"Actual delivery date",recorded:"Recorded on"},
} as const;

export function storeOrderTotals(order:StoreOrder){
  const quotaValueVnd=order.lines.reduce((sum,line)=>sum+BigInt(line.quotaQuantity)*BigInt(line.unitPriceVnd),BigInt(0));
  return {
    goodsValueVnd:BigInt(order.subtotalVnd)+quotaValueVnd,
    quotaValueVnd:Number(quotaValueVnd),
    cashSubtotalVnd:order.subtotalVnd,
    shippingFeeVnd:order.shippingFeeVnd,
    totalVnd:order.totalVnd,
  };
}

const CANCELLATION_REASONS={
  delivery_date_expired:{vi:"Quá ngày giao hàng",en:"Delivery date expired"},
  buyer_cancelled:{vi:"Khách hàng đã hủy đơn",en:"Cancelled by buyer"},
  reselection_expired:{vi:"Đã hết hạn chọn lại sản phẩm",en:"Reselection deadline expired"},
} as const;

export function storeCancellationReason(reason:string,locale:StoreLocale){
  return Object.prototype.hasOwnProperty.call(CANCELLATION_REASONS,reason)
    ? CANCELLATION_REASONS[reason as keyof typeof CANCELLATION_REASONS][locale]
    : reason;
}

export function storeOrderAddressLine(address:StoreOrder["shippingAddress"],names:StoreOrderAddressNames|null){
  return [address.address,names?.wardName||address.wardCode,names?.provinceName||address.provinceCode].filter(Boolean).join(", ");
}

export function storeShippingDiscountReason(reason:string,locale:StoreLocale){
 const reasons:Record<string,{vi:string;en:string}>={csa_companion_delivery:{vi:"Miễn phí giao kèm CSA",en:"Free delivery with CSA"},csa_round:{vi:"Giao hàng trong gói CSA",en:"Delivery included in CSA"},active_csa_with_csa_product:{vi:"Miễn phí theo quyền lợi CSA đã áp dụng",en:"Free delivery under saved CSA benefits"}};
 return Object.hasOwn(reasons,reason)?reasons[reason][locale]:'';
}

export function storeOrderActions(order:StoreOrder){
 const retail=!order.csa;
 return {
  cancel:retail&&!order.createdByAdmin&&order.status==="pending_review",
  buyAgain:retail&&order.canBuyAgain,
 };
}
const ORDER_LABELS:Record<StoreOrderStatus,Record<StoreLocale,string>>={pending_review:{vi:"Chờ xác nhận đơn",en:"Awaiting order confirmation"},pending_delivery:{vi:"Chờ giao",en:"Awaiting delivery"},delivered:{vi:"Đã giao",en:"Delivered"},completed:{vi:"Hoàn thành",en:"Completed"},cancelled:{vi:"Đã hủy",en:"Cancelled"}};
export function storeOrderStatusLabel(status:StoreOrderStatus,locale:StoreLocale){return ORDER_LABELS[status][locale]}
export function storeOrderStatusTone(status:StoreOrderStatus){return status==="pending_review"?"pending":status==="cancelled"?"cancelled":"confirmed"}
export function storeOrderHasDeadline(order:Pick<StoreOrder,"status"|"expiresAt"|"csa">){return !order.csa&&!!order.expiresAt&&order.status==="pending_review"}
export const STORE_ORDER_DEADLINE_LABEL={vi:"Hạn xác nhận đơn",en:"Order confirmation deadline"} as const;

export function storeOrderLineLabel(line:StoreOrderLine,locale:"vi"|"en"){
 return line.saleMode==="weight"
  ?`${formatStoreWeightKg(line.quantity,locale)} × ${money(line.unitPriceVnd)}/kg`
  :`${line.quantity} × ${formatUnitSize(line.unitSize)} ${line.unitLabel}`;
}
