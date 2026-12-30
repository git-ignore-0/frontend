import {formatStoreWeightKg,formatUnitSize} from "./store-format";
import {dateLabel,formatXu,money} from "../lib/format";
import {formatTime} from "../lib/date-format";
import type {AddressNames} from "../account/administrative-units-service";
import type {StoreOrder,StoreOrderLine,StoreOrderStatus,StorePaymentMethod,StorePaymentStatus,StoreReturnRequest} from "./store-order-model";
import type {StoreLocale} from "./store-model";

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

/** An order holds the codes of its ward and province; a customer only sees their names. */
export function storeOrderAddressLine(address:StoreOrder["shippingAddress"],names:AddressNames|null){
  return [address.address,names?.wardName,names?.provinceName].filter(Boolean).join(", ");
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
  pending_review:{vi:"Chờ xác nhận",en:"Awaiting confirmation"},
  preparing:{vi:"Đang chuẩn bị",en:"Preparing"},
  pending_delivery:{vi:"Đã sẵn sàng",en:"Ready"},
  shipping:{vi:"Đang giao",en:"Shipping"},
  delivered:{vi:"Chờ thanh toán",en:"Awaiting payment"},
  completed:{vi:"Hoàn thành",en:"Completed"},
  cancelled:{vi:"Đã hủy",en:"Cancelled"},
  returned:{vi:"Trả hàng",en:"Returned"},
};
export function storeOrderStatusLabel(status:StoreOrderStatus,locale:StoreLocale){return ORDER_LABELS[status][locale]}
/** Amber waits for something: the store's confirmation, or the payment. */
export function storeOrderBadgeTone(status:StoreOrderStatus){
 if(status==="pending_review"||status==="delivered")return "warning" as const;
 return status==="cancelled"||status==="returned"?"neutral" as const:"success" as const;
}
/** So many units, or a weight. */
export function storeOrderQuantityLabel(quantity:number,line:Pick<StoreOrderLine,"saleMode">,locale:StoreLocale){
 return line.saleMode==="weight"?formatStoreWeightKg(quantity,locale):String(quantity);
}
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
  partlyReturned:{vi:"Đã trả một phần",en:"Partly returned"},
  returnRequested:{vi:"Đã gửi yêu cầu trả hàng",en:"Return requested"},
  returnDeclined:{vi:"Shop từ chối trả hàng",en:"Return declined by the shop"},
} as const;
const ESTIMATE={vi:"Số lượng và tổng tiền tạm tính.",en:"Quantities and the total are estimates."};
const HEADLINES:Record<StoreOrderStatus,Record<StoreLocale,string>>={
  pending_review:{vi:"Chờ cửa hàng xác nhận",en:"Awaiting store confirmation"},
  preparing:{vi:"Đang chuẩn bị hàng",en:"Preparing your order"},
  pending_delivery:{vi:"Đã chốt hàng",en:"Quantities set"},
  shipping:{vi:"Đang giao hàng",en:"On its way"},
  delivered:{vi:"Đã giao hàng",en:"Delivered"},
  completed:{vi:"Hoàn thành",en:"Completed"},
  cancelled:{vi:"Đã hủy",en:"Cancelled"},
  returned:{vi:"Trả hàng",en:"Returned"},
};

/** What the page of an order says about its status. */
export function storeOrderStatusView(order:Pick<StoreOrder,"status"|"cancellationReason">,locale:StoreLocale){
  const {status,cancellationReason}=order,cancelled=status==="cancelled";
  return {
    cancelled,
    headline:HEADLINES[status][locale],
    note:status==="pending_review"||status==="preparing"?ESTIMATE[locale]:undefined,
    reason:cancelled&&cancellationReason?storeCancellationReason(cancellationReason,locale):undefined,
  };
}

export const storeOrderMoment=(time:string)=>`${dateLabel(time)} · ${formatTime(time)}`;
export type StoreOrderTimelineEntry={key:string;label:string;time:string;cancelled:boolean};

/** Every moment that happened, newest first. Payment may come before delivery. */
export function storeOrderTimeline(order:StoreOrder,locale:StoreLocale):StoreOrderTimelineEntry[]{
  const label=(key:keyof typeof TIMELINE_LABELS)=>TIMELINE_LABELS[key][locale];
  const request=order.returnRequest;
  // The shop can also record a return itself: then nothing was requested.
  const requested=!!request&&(request.status!=="approved"||request.lines.some(line=>line.requestedQuantity>0));
  const moments:[string,string,string|null,boolean][]=[
    ["placed",label(order.source==="admin"?"adminPlaced":"placed"),order.placedAt,false],
    ["confirmed",label("confirmed"),order.confirmedAt,false],
    ["prepared",label("prepared"),order.preparedAt,false],
    ["shipping",label("shipping"),order.shippingAt,false],
    ["delivered",label("delivered"),order.deliveredAt,false],
    ["paymentReceived",label("paymentReceived"),order.paymentReceivedAt,false],
    ["cancelled",label("cancelled"),order.cancelledAt,true],
    ["returned",label(order.partiallyReturned?"partlyReturned":"returned"),order.returnedAt,false],
    ["returnRequested",label("returnRequested"),requested?request.createdAt:null,false],
    ["returnDeclined",label("returnDeclined"),request?.status==="rejected"?request.decidedAt:null,true],
  ];
  return moments.flatMap(([key,text,time,cancelled])=>time?[{key,label:text,time,cancelled}]:[])
    .sort((left,right)=>Date.parse(left.time)-Date.parse(right.time)).reverse();
}

export function storeOrderDiscountLabel(couponTerms:StoreOrder["couponTerms"],locale:StoreLocale){
  if(!couponTerms)return undefined;
  return couponTerms.type==="fixed"
    ?money(BigInt(couponTerms.amountVnd))
    :`${couponTerms.percent.toLocaleString(locale==="vi"?"vi-VN":"en-US")}%`;
}

/**
 * The amounts of an order, which add up to its total. When the store changed the goods, their
 * ordered value comes first and the difference after it.
 */
export function storeOrderSummaryLines(order:StoreOrder,locale:StoreLocale):{label:string;value:string}[]{
  const vi=locale==="vi",totals=storeOrderTotals(order);
  const ordered=order.lines.reduce((sum,line)=>sum+BigInt(storeOrderLineAmount(line,true)),BigInt(0));
  const adjusted=totals.goodsValueVnd-ordered,zero=BigInt(0);
  const lines=adjusted===zero
    ?[{label:vi?"Giá trị sản phẩm":"Items",value:money(ordered)}]
    :[{label:vi?"Tiền hàng ban đầu":"Items as ordered",value:money(ordered)},
      {label:vi?"Điều chỉnh":"Adjustment",value:adjusted<zero?`−${money(-adjusted)}`:`+${money(adjusted)}`}];
  if(totals.quotaValueVnd>zero)lines.push({label:vi?"Quyền lợi CSA":"Covered by CSA",value:`−${money(totals.quotaValueVnd)}`});
  if(order.couponCode){
    const terms=storeOrderDiscountLabel(order.couponTerms,locale);
    lines.push({label:`${vi?"Giảm giá":"Discount"} ${order.couponCode}${terms?` (${terms})`:""}`,value:totals.discountVnd>0?`−${money(totals.discountVnd)}`:money(0)});
  }
  lines.push({label:vi?"Phí giao hàng":"Delivery",value:totals.shippingFeeVnd===0?(vi?"Miễn phí":"Free"):money(totals.shippingFeeVnd)});
  return lines;
}

const PAYMENT_METHOD:Record<StorePaymentMethod,Record<StoreLocale,string>>={bank_transfer:{vi:"Chuyển khoản",en:"Bank transfer"},cash:{vi:"Tiền mặt",en:"Cash"},coins:{vi:"Xu",en:"Xu"}};
export const storePaymentMethodLabel=(method:StorePaymentMethod,locale:StoreLocale)=>PAYMENT_METHOD[method][locale];

const PAYMENT_STATUS={
  not_required:{vi:"Không cần thanh toán",en:"No payment required",tone:"neutral"},
  unconfirmed:{vi:"Chưa thanh toán",en:"Not paid yet",tone:"warning"},
  refunded:{vi:"Đã hoàn tiền",en:"Refunded",tone:"neutral"},
  received:{vi:"Đã thanh toán",en:"Paid",tone:"success"},
} as const satisfies Record<StorePaymentStatus,unknown>;
const REFUNDED_IN_COINS={vi:"Đã hoàn xu",en:"Refunded in xu"} as const;
export const PAID_WITH_COINS={vi:"Đã trả đủ bằng xu",en:"Fully paid with xu"} as const;
/** Core leaves the order unconfirmed until its quantities are set, as the total may still change. */
export function storeCoinsCoverNote(order:Pick<StoreOrder,"status"|"paymentStatus"|"coinsUsed"|"amountDueVnd">,locale:StoreLocale){
  const covered=order.status!=="cancelled"&&order.paymentStatus==="unconfirmed"&&order.coinsUsed>0&&order.amountDueVnd===0;
  return covered?PAID_WITH_COINS[locale]:undefined;
}
/** Nothing for a cancelled order that was never paid. */
export function storePaymentStatusView(order:Pick<StoreOrder,"status"|"paymentStatus"|"paymentMethod"|"returnRequest"|"coinsUsed"|"amountDueVnd">,locale:StoreLocale){
  const {status,paymentStatus}=order,entry=PAYMENT_STATUS[paymentStatus];
  if(status==="cancelled"&&(paymentStatus==="unconfirmed"||paymentStatus==="not_required"))return undefined;
  const covered=storeCoinsCoverNote(order,locale);
  if(covered)return {label:covered,tone:"success"} as const;
  const inCoins=paymentStatus==="refunded"&&(order.paymentMethod==="coins"||(order.returnRequest?.refundCoins??0)>0);
  return {label:(inCoins?REFUNDED_IN_COINS:entry)[locale],tone:entry.tone};
}

/** The status and the payment are told beside it. */
export function storeOrderTotalLabel(order:Pick<StoreOrder,"status"|"preparedAt">,locale:StoreLocale){
  const vi=locale==="vi";
  if(order.status==="cancelled")return vi?"Giá trị đơn đã hủy":"Cancelled order value";
  if(order.preparedAt===null)return vi?"Tạm tính tổng":"Estimated total";
  return vi?"Tổng đơn hàng":"Order total";
}

const RETURN_STATUS={
  pending:{vi:"Chờ xác nhận",en:"Awaiting confirmation",tone:"warning"},
  approved:{vi:"Đã duyệt",en:"Accepted",tone:"success"},
  rejected:{vi:"Bị từ chối",en:"Declined",tone:"error"},
} as const satisfies Record<StoreReturnRequest["status"],unknown>;
export function storeReturnStatusView(status:StoreReturnRequest["status"],locale:StoreLocale){
  const entry=RETURN_STATUS[status];
  return {label:entry[locale],tone:entry.tone};
}

/** Where the buyer's return request stands, or what was paid back, in one line for a list. */
export function storeReturnNote(order:Pick<StoreOrder,"returnRequest"|"partiallyReturned">,locale:StoreLocale){
  const request=order.returnRequest,vi=locale==="vi";
  if(!request)return null;
  if(request.status==="pending")return vi?"Chờ xác nhận trả hàng":"Return awaiting confirmation";
  if(request.status==="rejected")return TIMELINE_LABELS.returnDeclined[locale];
  const parts:string[]=order.partiallyReturned?[TIMELINE_LABELS.partlyReturned[locale]]:[];
  if(request.refundVnd>0)parts.push(`${vi?"Đã hoàn":"Refunded"} ${request.refundCoins>0?formatXu(request.refundCoins,locale):money(request.refundVnd)}`);
  return parts.join(" · ")||null;
}
