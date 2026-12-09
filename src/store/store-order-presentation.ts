import {formatStoreWeightKg,formatUnitSize} from "./store-format";
import {money} from "../lib/format";
import type {StoreOrder,StoreOrderLine,StoreOrderStatus} from "./store-order-model";
import type {StoreLocale} from "./store-model";

export type StoreOrderAddressNames={provinceName:string;wardName:string};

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
  cancel:retail&&order.allowedActions.includes("cancel"),
  buyAgain:retail&&order.canBuyAgain,
 };
}
const ORDER_LABELS:Record<StoreOrderStatus,Record<StoreLocale,string>>={
  pending_review:{vi:"Đã gửi đơn, chờ NFV xác nhận",en:"Submitted, awaiting NFV confirmation"},
  preparing:{vi:"NFV đã xác nhận và đang chuẩn bị hàng",en:"Confirmed, NFV is preparing your goods"},
  pending_delivery:{vi:"Số lượng và tổng tiền đã chốt",en:"Quantities and total finalized"},
  shipping:{vi:"Hàng đang được giao",en:"On its way"},
  delivered:{vi:"Đã giao, chờ xác nhận thanh toán",en:"Delivered, awaiting payment confirmation"},
  completed:{vi:"Đã giao và thanh toán xong",en:"Delivered and paid"},
  cancelled:{vi:"Đơn đã hủy",en:"Order cancelled"},
};
const ORDER_TAB_LABELS:Record<StoreOrderStatus,Record<StoreLocale,string>>={
  pending_review:{vi:"Chờ xác nhận",en:"Awaiting confirmation"},
  preparing:{vi:"Đang chuẩn bị",en:"Preparing"},
  pending_delivery:{vi:"Đã sẵn sàng",en:"Ready"},
  shipping:{vi:"Đang giao",en:"Shipping"},
  delivered:{vi:"Chờ thanh toán",en:"Awaiting payment"},
  completed:{vi:"Hoàn thành",en:"Completed"},
  cancelled:{vi:"Đã hủy",en:"Cancelled"},
};
export function storeOrderStatusTabLabel(status:StoreOrderStatus,locale:StoreLocale){return ORDER_TAB_LABELS[status][locale]}
export function storeOrderStatusLabel(status:StoreOrderStatus,locale:StoreLocale){return ORDER_LABELS[status][locale]}
export function storeOrderStatusTone(status:StoreOrderStatus){return status==="pending_review"?"pending":status==="cancelled"?"cancelled":"confirmed"}
/** `ordered` shows what the customer asked for instead of the finalized quantity. */
export function storeOrderLineLabel(line:StoreOrderLine,locale:"vi"|"en",ordered=false){
 const quantity=ordered?line.orderedQuantity:line.quantity;
 return line.saleMode==="weight"
  ?`${formatStoreWeightKg(quantity,locale)} × ${money(line.unitPriceVnd)}/kg`
  :`${quantity} × ${formatUnitSize(line.unitSize)} ${line.unitLabel}`;
}
export function storeOrderLineAmount(line:StoreOrderLine,ordered=false){
 if(line.saleMode==="weight")return ordered?line.orderedCashSubtotalVnd:line.cashSubtotalVnd;
 return (ordered?line.orderedQuantity:line.quantity)*line.unitPriceVnd;
}

/** The ordered figure only matters once the finalized one differs from it. */
export function storeOrderLineChanged(line:StoreOrderLine){return line.quantity!==line.orderedQuantity}
export function storeOrderTotalChanged(order:Pick<StoreOrder,"totalVnd"|"orderedTotalVnd">){return order.totalVnd!==order.orderedTotalVnd}
