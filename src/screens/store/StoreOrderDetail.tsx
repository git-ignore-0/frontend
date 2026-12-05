"use client";
import {deliveryDateLabel} from "@/store/store-delivery";
import {STORE_COPY} from "@/data/store-copy";
import {storeOrderLineLabel,HISTORICAL_ORDER_DATES,storeOrderStatusSummary,storeOrderDeadlineLabel,storeShippingDiscountReason} from "@/store/store-order-presentation";

import {ResponsiveDialog} from "@/components/overlays/OverlayPrimitives";
import {useCallback,useEffect,useRef,useState,type ReactNode,type Ref} from "react";
import {useNFV} from "@/state/NFVContext";
import {useOrderAccess,type OrderAccess,type OrderMutation} from "@/store/store-order-access";
import {useOrderDetail} from "@/store/use-order-detail";
import {Button,DataState,Icon,MoneyLine,Status,Photo} from "@/components/UI";
import {StoreSection,StorePageHeading,StoreProductRow,StoreRecipientSummary,StoreSummaryAmounts,type StorePageNavigation} from "@/components/store/StorePrimitives";
import {useBuyAgain} from "@/store/use-buy-again";
import {money} from "@/lib/format";
import {formatDateTime} from "@/lib/date-format";
import {BankTransferPanel} from "@/components/BankTransferPanel";
import {StoreOrderCountdown} from "@/components/store/StoreOrderCountdown";
import {storeCancellationReason,storeOrderAddressLine,storeOrderTotals} from "@/store/store-order-presentation";
import type {StoreOrder,StorePaymentMethod,StorePaymentStatus} from "@/store/store-order-model";
import type {Locale} from "@/types";
import {useSiteSettings} from "@/hooks/useSiteSettings";
import {contactPresentation} from "@/lib/contact-settings";

const COPY={
 vi:{loading:"Đang tải đơn hàng…",failed:"Không thể tải đơn hàng",unknownMutation:"Kết quả thao tác chưa rõ. Thử lại để kiểm tra yêu cầu trước đó.",retry:"Thử lại",order:"Đơn hàng",products:"Sản phẩm",recipient:"Giao đến",summary:"Tổng kết",goods:"Giá trị sản phẩm",quotaValue:"Quyền lợi CSA",cashSubtotal:"Tiền hàng cần trả",shipping:"Phí giao",freeShipping:"Miễn phí theo quyền lợi CSA",total:"Tổng chuyển khoản",quota:"CSA",cash:"trả tiền",payment:"Thông tin chuyển khoản",bank:"Ngân hàng",account:"Số tài khoản",name:"Tên tài khoản",amount:"Số tiền",content:"Nội dung",copy:"Sao chép",copied:"Đã sao chép",report:"Tôi đã chuyển khoản",cancel:"Hủy đơn",expires:"Thời hạn còn lại",expired:"Đã hết thời hạn",reported:"Bạn đã báo chuyển khoản. Cửa hàng đang kiểm tra, chưa phải xác nhận đã nhận tiền.",zeroReview:"Đơn hàng đã được gửi và đang chờ cửa hàng duyệt.",contact:"Nếu cần thay đổi sau khi gửi đơn, hãy liên hệ cửa hàng",status:"Trạng thái đơn hàng",history:"Lịch sử",created:"Đã tạo",adminCreated:"Admin tạo đơn",transfer:"Khách báo đã chuyển",approved:"Cửa hàng đã duyệt",delivered:"Đã giao",cancelled:"Đã hủy",reason:"Lý do",paymentStatus:"Thanh toán",paymentMethod:"Hình thức thanh toán",refundAmount:"Số tiền hoàn",refundNote:"Ghi chú hoàn tiền",qrLoading:"Đang tải mã QR…",qrFailed:"Không thể tải mã QR. Bạn vẫn có thể chuyển khoản bằng thông tin bên cạnh.",paymentExpired:"Thời hạn thanh toán đã kết thúc. Hãy tải lại trạng thái đơn hàng trước khi tiếp tục.",paymentInvalid:"Thông tin thanh toán không hợp lệ. Vui lòng không chuyển khoản và liên hệ cửa hàng.",cancelledPaid:"Đơn đã hủy. Nếu bạn đã chuyển khoản, hãy liên hệ cửa hàng để đối soát và xử lý hoàn tiền thủ công. "},
 en:{loading:"Loading order…",failed:"Order could not be loaded",unknownMutation:"The action result is unknown. Retry to check the previous request.",retry:"Try again",order:"Order",products:"Products",recipient:"Deliver to",summary:"Summary",goods:"Product value",quotaValue:"CSA benefit",cashSubtotal:"Cash goods subtotal",shipping:"Delivery",freeShipping:"Free with the active CSA benefit",total:"Transfer total",quota:"CSA",cash:"cash",payment:"Bank transfer",bank:"Bank",account:"Account number",name:"Account name",amount:"Amount",content:"Transfer content",copy:"Copy",copied:"Copied",report:"I have transferred",cancel:"Cancel order",expires:"Time remaining",expired:"Expired",reported:"You reported the transfer. The store is reviewing it; this is not confirmation that funds were received.",zeroReview:"Your order has been submitted and is awaiting store review.",contact:"If you need a change after submitting, contact the store",status:"Order status",history:"History",created:"Created",adminCreated:"Created by admin",transfer:"Transfer reported",approved:"Store approved",delivered:"Delivered",cancelled:"Cancelled",reason:"Reason",paymentStatus:"Payment",paymentMethod:"Payment method",refundAmount:"Refund amount",refundNote:"Refund note",qrLoading:"Loading QR code…",qrFailed:"The QR code could not be loaded. You can still transfer using the details beside it.",paymentExpired:"The payment window has ended. Reload the order status before continuing.",paymentInvalid:"Payment information is invalid. Do not transfer and contact the store.",cancelledPaid:"This order was cancelled. If you transferred funds, contact the store for reconciliation and a manual refund."},
};
export const PAYMENT_METHOD:Record<StorePaymentMethod,Record<Locale,string>>={bank_transfer:{vi:"Chuyển khoản",en:"Bank transfer"},cash:{vi:"Tiền mặt",en:"Cash"}};
export const PAYMENT_STATUS:Record<StorePaymentStatus,Record<Locale,string>>={not_required:{vi:"Không cần thanh toán",en:"No payment required"},unconfirmed:{vi:"Chưa xác nhận",en:"Unconfirmed"},received:{vi:"Đã nhận tiền",en:"Received"},refund_required:{vi:"Cần hoàn tiền",en:"Refund required"},refunded:{vi:"Đã hoàn tiền",en:"Refunded"}};

type Props={
 access:OrderAccess;
 locale:Locale;
 initialOrder?:StoreOrder;
 onInitialOrderConsumed?:()=>void;
 onRetired?:(ownedFocus:boolean)=>void;
 returnTo?:"csa"|"orders"|StorePageNavigation;
 headingRef?:Ref<HTMLHeadingElement>;
};
type Dialog="cancel"|"claim"|"request";

export function StoreOrderShareUnavailable({locale}:{locale:Locale}){
 const vi=locale==="vi";
 return <div className="container order-detail-page store-commerce">
  <StorePageHeading title={COPY[locale].order} locale={locale} parent={{href:`/store/${locale}`,label:vi?"Về Cửa hàng":"Back to Store"}}/>
  <DataState kind="error" title={vi?"Không thể mở đơn hàng":"Order unavailable"}
   description={vi?"Liên kết chia sẻ không hợp lệ hoặc không còn khả dụng.":"This share link is invalid or no longer available."}/>
 </div>;
}

export function StoreOrderDetail({access,locale,initialOrder,onInitialOrderConsumed,onRetired,returnTo="orders",headingRef}:Props){
 const context=useOrderAccess(access);
 const ownedFocus=useRef(false);
 const captureFocusOnDetach=useCallback((node:HTMLDivElement|null)=>{
  if(!node)return;
  return ()=>{ownedFocus.current=node.contains(node.ownerDocument.activeElement)&&!node.closest("[inert]")};
 },[]);
 const notifyRetired=useCallback(()=>onRetired?.(ownedFocus.current),[onRetired]);
 const detail=useOrderDetail(context,locale,initialOrder,onInitialOrderConsumed,onRetired?notifyRetired:undefined);
 const {order,actions,addressNames,initialLoading,deadline,expired,mutation}=detail;
 const {copyToClipboard}=useNFV();
 const copy=COPY[locale],settings=useSiteSettings(locale),contact=contactPresentation(settings);
 const share=access.mode==="share";
 const parent:StorePageNavigation=share?{href:`/store/${locale}`,label:locale==="vi"?"Cửa hàng":"Store"}:typeof returnTo==="object"?returnTo:returnTo==="csa"
  ?{href:`/account/${locale}?tab=csa#csa-points-history`,label:locale==="vi"?"Lịch sử điểm":"Points history"}
  :{href:`/account/${locale}?tab=orders`,label:locale==="vi"?"Đơn hàng của tôi":"My orders"};
 const buyAgain=useBuyAgain(locale,!!actions?.buyAgain,context.identity);
 const [dialogState,setDialogState]=useState<{identity:string;value:Dialog}|null>(null);
 if(dialogState&&(dialogState.identity!==context.identity||detail.status==="retired"||detail.status==="upgrade"))setDialogState(null);
 const dialog=order&&dialogState?.identity===context.identity?dialogState.value:null;
 const setDialog=(value:Dialog|null)=>{if(detail.isViewCurrent())setDialogState(value?{identity:context.identity,value}:null)};
 const submit=async(action:OrderMutation)=>{
  if(await detail.submit(action))setDialogState(current=>current===dialogState?null:current);
 };

 const busy=mutation?.status==="pending"?mutation.intent.action:"";
 const retryIntent=mutation?.status==="uncertain"||mutation?.status==="pending"&&mutation.replaying?mutation.intent:null;
 const unresolved=!!retryIntent;
 const state=detail.blocking?"loading":detail.status==="refreshing"?"ready":detail.status;
 const paymentAreaRef=useRef<HTMLDivElement>(null);
 const hasPaymentArea=!!actions?.showPayment;
 // Retain only the transfer area; history disclosure must remain free to shrink.
 useEffect(()=>{
  if(initialLoading)return;
  const cleanups=[paymentAreaRef.current].map(element=>{
   if(!element)return ()=>{};
   let width=0,height=0;
   const measure=()=>{
    const nextWidth=element.getBoundingClientRect().width;
    if(nextWidth!==width){width=nextWidth;height=0;element.style.minHeight=""}
    height=Math.max(height,element.getBoundingClientRect().height);
    element.style.minHeight=`${height}px`;
   };
   measure();
   const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(measure):null;
   observer?.observe(element);
   return()=>{observer?.disconnect();element.style.minHeight=""};
  });
  return()=>cleanups.forEach(cleanup=>cleanup());
 },[context.identity,initialLoading,hasPaymentArea]);
 // Detach the whole root on retirement so its ref can check focus before its controls are removed.
 const retiredWithCallback=state==="retired"&&!!onRetired;
 const feedback=(children:ReactNode)=><div className="container order-detail-page store-commerce"
  key={retiredWithCallback?"retired":undefined} ref={onRetired&&!retiredWithCallback?captureFocusOnDetach:undefined}>
  {(parent.onClick||share)&&<StorePageHeading title={copy.order} locale={locale} parent={parent} headingRef={headingRef}/>}
  {children}
 </div>;
 if(context.verification==="error")return feedback(<DataState kind="error" title={locale==="vi"?"Không thể kiểm tra phiên đăng nhập":"Could not verify your session"} description={context.verificationError} action={{label:copy.retry,onClick:()=>void context.refreshVerification()}}/>);
 if(share&&state==="retired")return <StoreOrderShareUnavailable locale={locale}/>;
 if(initialLoading)return feedback(<div className="order-detail-initial-loading"><DataState kind="loading" title={copy.loading}/></div>);
 if(state==="upgrade")return feedback(<DataState kind="error" title={STORE_COPY[locale].contractUpgrade} action={{label:STORE_COPY[locale].reload,onClick:()=>window.location.reload()}}/>);
 if(!order||!actions)return feedback(<div className="order-detail-initial-loading"><DataState kind="error" title={copy.failed} action={state==="retired"?undefined:{label:copy.retry,onClick:()=>void detail.retry()}}/></div>);
 const totals=storeOrderTotals(order),events=order.isHistorical?[]:[{label:order.createdByAdmin?copy.adminCreated:copy.created,time:order.placedAt},{label:copy.transfer,time:order.transferReportedAt},{label:copy.approved,time:order.approvedAt},{label:locale==="vi"?"Đã nhận tiền":"Payment received",time:order.paymentReceivedAt},{label:order.workflowVersion===2?(locale==="vi"?"Mở đối soát":"Reconciliation opened"):(locale==="vi"?"Yêu cầu hoàn tiền":"Refund requested"),time:order.refundRequestedAt},{label:locale==="vi"?"Kết thúc yêu cầu hoàn":"Refund request closed",time:order.refundRequestClosedAt},{label:locale==="vi"?"Đã hoàn tiền":"Refunded",time:order.refundedAt},{label:copy.delivered,time:order.deliveredAt},{label:copy.cancelled,time:order.cancelledAt}].filter(item=>item.time).sort((a,b)=>Date.parse(a.time!)-Date.parse(b.time!));
 const statusBadge=<Status status={["payment_pending","pending_review","payment_review"].includes(order.status)?"pending":order.status==="cancelled"?"cancelled":"confirmed"} label={storeOrderStatusSummary(order,locale)}/>;
 const deliveryDate=order.csa?.round.deliveryDate??order.deliveryDate;
 const contactLine=(contact.phone||contact.email)&&<p className="store-order-contact">{copy.contact}: {contact.phone&&<a href={contact.phoneHref}>{contact.phone}</a>}{contact.phone&&contact.email?" · ":null}{contact.email&&<a href={`mailto:${contact.email}`}>{contact.email}</a>}</p>;
 const {payment}=order;
 const paymentPending=actions.showPayment,paymentExpired=paymentPending&&expired;
 const mutationError=unresolved?copy.unknownMutation:mutation?.status==="idle"&&mutation.failed?copy.failed:"";
 const cancelRefundLabel=order.workflowVersion===2?(locale==="vi"?"Hủy đơn và yêu cầu hoàn tiền":"Cancel order and request refund"):(locale==="vi"?"Hủy và yêu cầu hoàn tiền":"Cancel and request refund");
 return <div className="container order-detail-page store-commerce" ref={onRetired?captureFocusOnDetach:undefined}>
  <StorePageHeading title={`${copy.order} ${order.referenceCode}`} locale={locale} parent={parent} headingRef={headingRef} titleAction={<button type="button" className="icon-btn" aria-label={locale==="vi"?"Sao chép mã đơn hàng":"Copy order code"} title={locale==="vi"?"Sao chép mã đơn hàng":"Copy order code"} onClick={()=>void copyToClipboard(order.referenceCode,detail.isViewCurrent)}><Icon name="copy" size={15}/></button>}/>
  <div className="store-order-flow">
   <StoreSection title={copy.status} className="store-order-status">
    {order.isHistorical?<div className="store-order-current-status">{statusBadge}</div>:<details className="store-order-history-toggle">
     <summary>
      <span className="store-order-current-status">
       {statusBadge}
       {events.at(-1)?.time&&<time dateTime={events.at(-1)!.time!}>{formatDateTime(events.at(-1)!.time!)}</time>}
      </span>
      <span className="store-history-control"><span className="store-history-expand">{locale==="vi"?"Xem lịch sử":"View history"}</span><span className="store-history-collapse">{locale==="vi"?"Thu gọn":"Collapse"}</span><Icon name="chev" size={14}/></span>
     </summary>
     <ol className="store-order-history" aria-label={copy.history}>{events.map(item=><li key={item.label}><span>{item.label}</span><time dateTime={item.time!}>{formatDateTime(item.time!)}</time></li>)}</ol>
    </details>}
    <dl className="store-order-meta">
     <div className="store-info-row"><dt>{order.isHistorical?HISTORICAL_ORDER_DATES[locale].delivery:locale==="vi"?"Ngày giao hàng":"Delivery date"}</dt><dd><time dateTime={deliveryDate??undefined}>{deliveryDateLabel(deliveryDate)}</time></dd></div>
     {order.isHistorical&&<div className="store-info-row"><dt>{HISTORICAL_ORDER_DATES[locale].recorded}</dt><dd><time dateTime={order.createdAt}>{formatDateTime(order.createdAt)}</time></dd></div>}
     {deadline&&<div className="store-info-row"><dt>{storeOrderDeadlineLabel(order,locale)}</dt><dd><StoreOrderCountdown at={deadline.at} expiredLabel={copy.expired}/></dd></div>}
    </dl>
    {order.csa&&<div className="store-order-csa">
     <div className="store-order-round"><strong>{order.csa.round.name}</strong>{!share&&<a className="acc-text-link" href={`/account/csa-rounds/${order.csa.round.id}/${locale}`}>{detail.canReselect?(locale==="vi"?"Chọn lại":"Choose again"):(locale==="vi"?"Xem đợt CSA":"View CSA round")}</a>}</div>
     {order.csa.selection.state==="reselecting"&&order.csa.selection.reopenUntil&&<p className="store-status-note">{locale==="vi"?"Hạn chọn lại":"Choose again by"}: <time dateTime={order.csa.selection.reopenUntil}>{formatDateTime(order.csa.selection.reopenUntil)}</time></p>}
    </div>}
    {order.cancellationReason&&<p className="store-status-note"><strong>{copy.reason}:</strong> {storeCancellationReason(order.cancellationReason,locale)}</p>}
    {(order.status==="pending_review"||order.status==="payment_review")&&<><p className="store-status-note">{order.workflowVersion===2&&order.status==="pending_review"?copy.zeroReview:order.transferReportedAt?copy.reported:copy.zeroReview}</p>{contactLine}</>}
    {actions.requestRefundNotice&&<><p className="store-status-note">{copy.cancelledPaid}</p>{contactLine}</>}
    {order.refundRequestClosedReason&&<p className="store-status-note">{order.refundRequestClosedReason}</p>}
   </StoreSection>
   <StoreSection title={copy.recipient} className="store-order-address"><StoreRecipientSummary name={order.shippingAddress.recipientName} phone={order.shippingAddress.phoneNumber} address={storeOrderAddressLine(order.shippingAddress,addressNames)}/></StoreSection>
   <StoreSection title={copy.products} className="store-order-products">{order.lines.map(line=><StoreProductRow key={line.id} name={line.name} image={<Photo src={line.imageUrl??undefined} alt={line.name} locale={locale}/>} meta={storeOrderLineLabel(line,locale)} amount={money(line.saleMode==="weight"?line.cashSubtotalVnd:line.quantity*line.unitPriceVnd)} actions={line.quotaQuantity>0?<span className="store-csa-usage">{locale==="vi"?`Dùng ${line.quotaUnits} điểm CSA`:`Use ${line.quotaUnits} CSA points`}</span>:undefined}/>)}</StoreSection>
   {paymentPending&&<StoreSection title={copy.payment} className="store-order-transfer">
    <div ref={paymentAreaRef} className="order-detail-transfer-body">
    {paymentExpired?<DataState compact kind={state==="loading"?"loading":"error"} title={copy.expired} description={copy.paymentExpired} action={state==="loading"||busy?undefined:{label:copy.retry,onClick:()=>void detail.retry()}}/>:actions.paymentQr&&payment?<BankTransferPanel appearance="store" payment={{...payment,amount:order.totalVnd,qr:actions.paymentQr}} formatAmount={money} busy={!!busy} isViewCurrent={share?detail.isViewCurrent:undefined} labels={{bank:copy.bank,account:copy.account,name:copy.name,content:copy.content,amount:copy.amount,copyAccount:locale==="vi"?"Sao chép số tài khoản":"Copy account number",copyContent:locale==="vi"?"Sao chép nội dung chuyển khoản":"Copy transfer content",copied:copy.copied,qrAlt:copy.payment,qrFailed:copy.qrFailed}}/>:<><div className="callout" role="alert">{copy.paymentInvalid}</div>{contactLine}</>}
    </div>
   </StoreSection>}
   <StoreSection title={locale==="vi"?"Đơn hàng của bạn":"Your order"} className="store-order-payment store-summary">
    <StoreSummaryAmounts totalLabel={locale==="vi"?"Tổng đơn hàng":"Order total"} locale={locale} goods={money(totals.goodsValueVnd)} shipping={totals.shippingFeeVnd===0?(locale==="vi"?"Miễn phí":"Free"):money(totals.shippingFeeVnd)} benefit={totals.quotaValueVnd>0?`−${money(totals.quotaValueVnd)}`:undefined} cashSubtotal={order.coupon?money(order.subtotalVnd):undefined} voucher={order.coupon?{code:order.coupon.code,discount:`−${money(order.discountAmountVnd)}`}:undefined} total={money(totals.totalVnd)}/>
    {order.shippingDiscountReason&&<p className="sm muted">{storeShippingDiscountReason(order.shippingDiscountReason,locale)}</p>}
    <div className="store-order-payment-state">
     {order.totalVnd>0&&<MoneyLine label={copy.paymentMethod} value={PAYMENT_METHOD[order.paymentMethod][locale]}/>}
     <MoneyLine label={copy.paymentStatus} value={PAYMENT_STATUS[order.paymentStatus][locale]}/>
     {order.refundAmountVnd!==null&&order.refundAmountVnd!==undefined&&<MoneyLine label={copy.refundAmount} value={money(order.refundAmountVnd)}/>}
     {order.refundNote&&<p className="sm muted"><strong>{copy.refundNote}:</strong> {order.refundNote}</p>}
    </div>
    {(actions.report||actions.cancel||actions.cancelRefund||actions.requestRefund||unresolved||actions.buyAgain)&&<div className="store-order-actions">
     {paymentPending&&!paymentExpired&&actions.report&&<Button loading={busy==="report"} disabled={!!busy||unresolved||!detail.canMutate||expired} onClick={()=>void submit("report")}>{order.workflowVersion===2?(locale==="vi"?"Xác nhận đã chuyển khoản":"Report bank transfer"):copy.report}</Button>}
     {!unresolved&&actions.cancel&&<Button variant="outline" loading={busy==="cancel"} disabled={!!busy||!detail.canMutate||expired} onClick={()=>order.status==="payment_pending"?setDialog("cancel"):void submit("cancel")}>{copy.cancel}</Button>}
     {!unresolved&&actions.offerCancelRefund&&<Button variant="outline" disabled={!!busy||!detail.canMutate||expired} onClick={()=>setDialog("claim")}>{cancelRefundLabel}</Button>}
     {!unresolved&&actions.requestRefund&&<Button variant="outline" disabled={!!busy||!detail.canMutate} onClick={()=>setDialog("request")}>{locale==="vi"?"Yêu cầu hoàn tiền":"Request refund"}</Button>}
     {unresolved&&retryIntent&&!dialog&&<Button loading={!!busy} disabled={!!busy||!detail.canMutate} onClick={()=>void submit(retryIntent.action)}>{copy.retry}</Button>}
     {actions.buyAgain&&<Button variant="outline" className="store-buy-again" loading={!!buyAgain.busy} disabled={!!buyAgain.busy} onClick={()=>void buyAgain.start(order.id,detail.isViewCurrent)}><Icon name="refresh" size={15}/>{locale==="vi"?"Mua lại":"Buy again"}</Button>}
    </div>}
    {buyAgain.error&&<div className="callout" role="alert">{buyAgain.error} {buyAgain.chooseAgain&&<a className="inline-link" href={`/store/${locale}`}>{locale==="vi"?"Chọn lại ở Cửa hàng":"Choose products in the Store"}</a>}</div>}
    {state==="error"&&!paymentExpired?<DataState kind="error" title={copy.failed} action={{label:copy.retry,onClick:()=>void detail.retry()}}/>:mutationError&&<p className="help-error" role="alert">{mutationError}</p>}
   </StoreSection>
  </div>
  {dialog&&<ResponsiveDialog title={locale==="vi"?(dialog==="cancel"?"Bạn đã chuyển khoản chưa?":dialog==="claim"?cancelRefundLabel:"Yêu cầu hoàn tiền"):(dialog==="cancel"?"Have you transferred?":dialog==="claim"?cancelRefundLabel:"Request refund")} closeLabel={locale==="vi"?"Đóng":"Close"} onClose={()=>{if(!busy)setDialog(null)}}>
    {dialog!=="cancel"&&<p>{locale==="vi"?"Khoản chuyển sẽ chờ cửa hàng đối soát.":"The store will reconcile the transfer."}</p>}
    <div className="store-order-dialog-actions">
    {dialog==="cancel"&&<Button variant="outline" loading={busy==="cancel"} disabled={!!busy||unresolved||!detail.canMutate||!actions.cancel||expired} onClick={()=>void submit("cancel")}>{locale==="vi"?"Chưa chuyển — Hủy đơn":"Not transferred — Cancel order"}</Button>}
    <Button loading={!!busy} disabled={!!busy||unresolved||!detail.canMutate||!(dialog==="request"?actions.requestRefund:actions.cancelRefund)||dialog!=="request"&&expired} onClick={()=>void submit(dialog==="request"?"requestRefund":"cancelRefund")}>{locale==="vi"?(dialog==="cancel"?"Đã chuyển — Hủy và yêu cầu hoàn tiền":dialog==="request"?"Yêu cầu hoàn tiền":cancelRefundLabel):(dialog==="cancel"?"Transferred — Cancel and request refund":dialog==="request"?"Request refund":cancelRefundLabel)}</Button>
    {unresolved&&retryIntent&&<Button loading={!!busy} disabled={!!busy||!detail.canMutate} onClick={()=>void submit(retryIntent.action)}>{copy.retry}</Button>}
    </div>
    {state!=="ready"&&<DataState kind={state==="loading"?"loading":"error"} title={state==="loading"?copy.loading:copy.failed} action={state==="error"?{label:copy.retry,onClick:()=>void detail.retry()}:undefined}/>}
    {mutationError&&<p role="alert" className="help-error">{mutationError}</p>}
  </ResponsiveDialog>}
 </div>;
}
