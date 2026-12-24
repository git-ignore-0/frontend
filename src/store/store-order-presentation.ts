import {formatStoreWeightKg,formatUnitSize} from "./store-format";
import {money} from "../lib/format";
import type {StoreOrder,StoreOrderLine,StoreOrderStatus} from "./store-order-model";
import type {StoreLocale} from "./store-model";

export type StoreOrderAddressNames={provinceName:string;wardName:string};

export function storeOrderTotals(order:StoreOrder){
  const quotaValueVnd=order.lines.reduce((sum,line)=>sum+BigInt(line.quotaQuantity)*BigInt(line.unitPriceVnd),BigInt(0));
  return {
    goodsValueVnd:BigInt(order.subtotalVnd)+quotaValueVnd,
    quotaValueVnd,
    discountVnd:order.discountVnd,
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
  returned:{vi:"Trả hàng",en:"Returned"},
};
const ORDER_TAB_LABELS:Record<StoreOrderStatus,Record<StoreLocale,string>>={
  pending_review:{vi:"Chờ xác nhận",en:"Awaiting confirmation"},
  preparing:{vi:"Đang chuẩn bị",en:"Preparing"},
  pending_delivery:{vi:"Đã sẵn sàng",en:"Ready"},
  shipping:{vi:"Đang giao",en:"Shipping"},
  delivered:{vi:"Chờ thanh toán",en:"Awaiting payment"},
  completed:{vi:"Hoàn thành",en:"Completed"},
  cancelled:{vi:"Đã hủy",en:"Cancelled"},
  returned:{vi:"Trả hàng",en:"Returned"},
};
export function storeOrderStatusTabLabel(status:StoreOrderStatus,locale:StoreLocale){return ORDER_TAB_LABELS[status][locale]}
export function storeOrderStatusLabel(status:StoreOrderStatus,locale:StoreLocale){return ORDER_LABELS[status][locale]}
export function storeOrderStatusTone(status:StoreOrderStatus){return status==="pending_review"?"pending":status==="cancelled"||status==="returned"?"cancelled":"confirmed"}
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
/** Admin removed the line while preparing: nothing of it is delivered or charged. */
export function storeOrderLineRemoved(line:Pick<StoreOrderLine,"quantity">){return line.quantity===0}
/** Admin added the Product while preparing: the buyer never ordered it. */
export function storeOrderLineAdded(line:Pick<StoreOrderLine,"orderedQuantity">){return line.orderedQuantity===0}
const LINE_NOTES={removed:{vi:"Đã bỏ khi chuẩn bị",en:"Removed while preparing"},added:{vi:"Thêm khi chuẩn bị",en:"Added while preparing"}} as const;
export function storeOrderLineNote(line:Pick<StoreOrderLine,"quantity"|"orderedQuantity">,locale:"vi"|"en"){
 if(storeOrderLineRemoved(line))return LINE_NOTES.removed[locale];
 return storeOrderLineAdded(line)?LINE_NOTES.added[locale]:null;
}

const TIMELINE_LABELS={
  placed:{vi:"Đã đặt",en:"Placed"},
  adminPlaced:{vi:"Admin tạo đơn",en:"Created by admin"},
  confirmed:{vi:"Đã xác nhận",en:"Confirmed"},
  prepared:{vi:"Đã chốt số lượng",en:"Quantities set"},
  shipping:{vi:"Đang giao",en:"Shipping"},
  delivered:{vi:"Đã giao",en:"Delivered"},
  paymentReceived:{vi:"Đã nhận tiền",en:"Payment received"},
  cancelled:{vi:"Đã hủy",en:"Cancelled"},
  returned:{vi:"Trả hàng",en:"Returned"},
} as const;
/** The progress bar reuses the timeline wording, apart from its own "Preparing" stage. */
const STAGES=[TIMELINE_LABELS.placed,{vi:"Chuẩn bị",en:"Preparing"},TIMELINE_LABELS.shipping,TIMELINE_LABELS.delivered] as const;
const ESTIMATE={vi:"Số lượng và tiền là tạm tính, cửa hàng sẽ chốt khi chuẩn bị hàng.",en:"Quantities and amounts are estimates. The store sets the final figures while preparing your order."};
/** Customer-facing wording per status. Several internal statuses share one stage on the progress bar. */
const STATUS_VIEW:Record<StoreOrderStatus,{stage:number;tone:"wait"|"ok"|"cancelled";icon:string;headline:Record<StoreLocale,string>;description:Record<StoreLocale,string>}>={
  pending_review:{stage:0,tone:"wait",icon:"clock",headline:{vi:"Chờ cửa hàng xác nhận",en:"Awaiting store confirmation"},description:ESTIMATE},
  preparing:{stage:1,tone:"ok",icon:"box",headline:{vi:"Đang chuẩn bị hàng",en:"Preparing your order"},description:ESTIMATE},
  pending_delivery:{stage:1,tone:"ok",icon:"box",headline:{vi:"Đang chuẩn bị hàng",en:"Preparing your order"},description:{vi:"Cửa hàng đã chốt số lượng thực tế.",en:"The store has set the final quantities."}},
  shipping:{stage:2,tone:"ok",icon:"truck",headline:{vi:"Đang giao hàng",en:"On its way"},description:{vi:"Hàng đang trên đường giao đến bạn.",en:"Your order is on its way to you."}},
  delivered:{stage:3,tone:"ok",icon:"check",headline:{vi:"Đã giao hàng",en:"Delivered"},description:{vi:"Đơn hàng đã được giao.",en:"Your order has been delivered."}},
  completed:{stage:3,tone:"ok",icon:"check",headline:{vi:"Hoàn thành",en:"Completed"},description:{vi:"Đơn hàng đã được giao và hoàn tất.",en:"Your order has been delivered and settled."}},
  cancelled:{stage:0,tone:"cancelled",icon:"alert",headline:{vi:"Đơn đã hủy",en:"Order cancelled"},description:{vi:"",en:""}},
  returned:{stage:3,tone:"ok",icon:"refresh",headline:{vi:"Trả hàng",en:"Returned"},description:{vi:"Đơn hàng đã được duyệt trả.",en:"The return of this order was accepted."}},
};
const CANCELLED_AT={vi:"Hủy lúc",en:"Cancelled at"},REASON={vi:"Lý do",en:"Reason"};
export type StoreOrderStage={key:string;label:string;state:"done"|"current"|"stopped"|"upcoming"};
export type StoreOrderStatusView={tone:"wait"|"ok"|"cancelled";icon:string;headline:string;description:string;timeLabel:string;time:string|null;reason:string|null;stages:StoreOrderStage[]};

/** The four-stage bar. A cancelled order stops where it was when it was cancelled. */
export function storeOrderStatusView(order:StoreOrder,locale:StoreLocale):StoreOrderStatusView{
  const entry=STATUS_VIEW[order.status],cancelled=entry.tone==="cancelled";
  const reached=[order.placedAt,order.confirmedAt,order.shippingAt,order.deliveredAt].reduce((last,time,index)=>time?index:last,0);
  const at=cancelled?reached:entry.stage;
  const reason=cancelled&&order.cancellationReason?`${REASON[locale]}: ${storeCancellationReason(order.cancellationReason,locale)}`:null;
  return {
    tone:entry.tone,icon:entry.icon,headline:entry.headline[locale],description:entry.description[locale],
    timeLabel:CANCELLED_AT[locale],time:cancelled?order.cancelledAt:null,reason,
    stages:STAGES.map((label,index)=>({key:String(index),label:label[locale],state:index<at?"done":index>at?"upcoming":cancelled?"stopped":"current"})),
  };
}

export type StoreOrderTimelineEntry={key:string;label:string;time:string;cancelled:boolean};

/** Every moment that happened, in the order it happened. Payment may come before delivery. */
export function storeOrderTimeline(order:StoreOrder,locale:StoreLocale):StoreOrderTimelineEntry[]{
  const label=(key:keyof typeof TIMELINE_LABELS)=>TIMELINE_LABELS[key][locale];
  const moments:[string,string,string|null,boolean][]=[
    ["placed",label(order.source==="admin"?"adminPlaced":"placed"),order.placedAt,false],
    ["confirmed",label("confirmed"),order.confirmedAt,false],
    ["prepared",label("prepared"),order.preparedAt,false],
    ["shipping",label("shipping"),order.shippingAt,false],
    ["delivered",label("delivered"),order.deliveredAt,false],
    ["paymentReceived",label("paymentReceived"),order.paymentReceivedAt,false],
    ["cancelled",label("cancelled"),order.cancelledAt,true],
    ["returned",label("returned"),order.returnedAt,false],
  ];
  return moments.flatMap(([key,text,time,cancelled])=>time?[{key,label:text,time,cancelled}]:[])
    .sort((left,right)=>Date.parse(left.time)-Date.parse(right.time));
}

export function storeOrderDiscountLabel(couponTerms:StoreOrder["couponTerms"],locale:StoreLocale){
  if(!couponTerms)return undefined;
  return couponTerms.type==="fixed"
    ?money(BigInt(couponTerms.amountVnd))
    :`${couponTerms.percent.toLocaleString(locale==="vi"?"vi-VN":"en-US")}%`;
}

export function storeOrderTotalLabel(order:Pick<StoreOrder,"status"|"paymentStatus"|"totalVnd"|"preparedAt">,locale:StoreLocale){
  const vi=locale==="vi";
  if(order.status==="returned")return vi?"Tổng đơn hàng · Trả hàng":"Order total · Returned";
  if(order.status==="cancelled")return vi?"Tổng đơn hàng · Đã hủy":"Order total · Cancelled";
  if(order.paymentStatus==="received")return vi?"Tổng đơn hàng · Đã thanh toán":"Order total · Paid";
  if(order.totalVnd===0)return vi?"Không cần thanh toán":"No payment required";
  if(order.preparedAt===null)return vi?"Tạm tính":"Estimated total";
  return vi?"Tổng thanh toán":"Total due";
}

/** Where the buyer's return request stands, or what was paid back. */
export function storeReturnNote(order:Pick<StoreOrder,"returnRequest">,locale:StoreLocale,withReason=true){
  const request=order.returnRequest,vi=locale==="vi";
  if(!request)return null;
  if(request.status==="pending")return vi?"Chờ xác nhận trả hàng":"Return awaiting confirmation";
  if(request.status==="rejected"){
    const declined=vi?"Từ chối trả hàng":"Return declined";
    return withReason?`${declined}: ${request.rejectionReason}`:declined;
  }
  return request.refundVnd>0?`${vi?"Đã hoàn":"Refunded"} ${money(request.refundVnd)}`:null;
}
