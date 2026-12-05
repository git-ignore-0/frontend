import {formatStoreWeightKg,formatUnitSize} from "./store-format";
import {money} from "../lib/format";
import {validStorePaymentQr,type StoreOrder,type StoreOrderLine} from "./store-order-model";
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
  payment_expired:{vi:"Quá hạn thanh toán",en:"Payment deadline expired"},
  payment_review_expired:{vi:"Quá hạn xác nhận thanh toán",en:"Payment confirmation deadline expired"},
  expired:{vi:"Hết thời hạn thanh toán",en:"Payment deadline expired"},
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

function storePaymentQr(order:StoreOrder,showPayment:boolean){
  const {payment}=order;
  if(!showPayment||(order.workflowVersion===2&&!order.approvedAt))return null;
  return payment?.qrPayload&&validStorePaymentQr(payment,order.totalVnd)?payment.qrPayload:null;
}

export function storeShippingDiscountReason(reason:string,locale:StoreLocale){
 const reasons:Record<string,{vi:string;en:string}>={csa_companion_delivery:{vi:"Miễn phí giao kèm CSA",en:"Free delivery with CSA"},csa_round:{vi:"Giao hàng trong gói CSA",en:"Delivery included in CSA"},active_csa_with_csa_product:{vi:"Miễn phí theo quyền lợi CSA đã áp dụng",en:"Free delivery under saved CSA benefits"}};
 return Object.hasOwn(reasons,reason)?reasons[reason][locale]:'';
}

export function storeOrderActions(order:StoreOrder){
 const money=order.totalVnd>0,retail=!order.csa,v2=order.workflowVersion===2;
 const paymentPending=order.status==="payment_pending",paymentReview=order.status==="payment_review";
 const showPayment=retail&&money&&paymentPending,paymentQr=storePaymentQr(order,showPayment);
 return {
  showPayment,paymentQr,report:paymentQr!==null,
  cancel:retail&&!order.createdByAdmin&&(v2?order.status==="pending_review":paymentPending),
  cancelRefund:retail&&!order.createdByAdmin&&money&&(paymentPending||(v2?paymentReview:order.status==="pending_review")),
  requestRefund:retail&&!v2&&money&&order.status==="cancelled"&&order.refundStatus===null,
  buyAgain:retail&&order.canBuyAgain&&!(v2&&(paymentPending||paymentReview)),
 };
}
const ORDER_LABELS={pending_review:{vi:"Chờ xác nhận đơn",en:"Awaiting order confirmation"},payment_pending:{vi:"Chờ thanh toán",en:"Awaiting payment"},payment_review:{vi:"Chờ xác nhận thanh toán",en:"Awaiting payment confirmation"},pending_delivery:{vi:"Chờ giao",en:"Awaiting delivery"},delivered:{vi:"Đã giao",en:"Delivered"},cancelled:{vi:"Đã hủy",en:"Cancelled"}} as const;
export function storeOrderStatusLabel(order:Pick<StoreOrder,"status"|"workflowVersion">,locale:StoreLocale){return order.status==="pending_review"&&order.workflowVersion===1?(locale==="vi"?"Chờ duyệt":"Awaiting review"):ORDER_LABELS[order.status][locale]}
export function storeRefundStatusLabel(order:Pick<StoreOrder,"refundStatus"|"workflowVersion"|"paymentStatus">,locale:StoreLocale){return order.refundStatus==="pending"?(order.workflowVersion===2&&order.paymentStatus==="unconfirmed"?(locale==="vi"?"Chờ đối soát":"Awaiting reconciliation"):(locale==="vi"?"Chờ hoàn":"Awaiting refund")):order.refundStatus==="refunded"?(locale==="vi"?"Đã hoàn":"Refunded"):""}
export function storeOrderStatusSummary(order:Pick<StoreOrder,"status"|"workflowVersion"|"refundStatus"|"paymentStatus">,locale:StoreLocale){
 const status=storeOrderStatusLabel(order,locale),refund=order.status==="cancelled"?storeRefundStatusLabel(order,locale):"";
 return refund?`${status} · ${refund}`:status;
}
export function storeOrderHasDeadline(order:Pick<StoreOrder,"status"|"expiresAt"|"csa">){return !order.csa&&!!order.expiresAt&&["pending_review","payment_pending","payment_review"].includes(order.status)}
export function storeOrderDeadlineLabel(order:Pick<StoreOrder,"status"|"workflowVersion">,locale:StoreLocale){if(order.status==="pending_review")return order.workflowVersion===2?(locale==="vi"?"Hạn xác nhận đơn":"Order confirmation deadline"):(locale==="vi"?"Hạn duyệt":"Review deadline");return order.status==="payment_review"?(locale==="vi"?"Hạn xác nhận thanh toán":"Payment confirmation deadline"):(locale==="vi"?"Hạn thanh toán":"Payment deadline")}

export function storeOrderLineLabel(line:StoreOrderLine,locale:"vi"|"en"){
 return line.saleMode==="weight"
  ?`${formatStoreWeightKg(line.quantity,locale)} × ${money(line.unitPriceVnd)}/kg`
  :`${line.quantity} × ${formatUnitSize(line.unitSize)} ${line.unitLabel}`;
}
