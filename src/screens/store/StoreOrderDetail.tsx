"use client";
import {deliveryDateLabel} from "@/store/store-delivery";
import {STORE_COPY} from "@/data/store-copy";
import {storeOrderLineLabel,storeOrderLineAmount,storeOrderLineChanged,storeOrderTotalChanged,storeOrderStatusLabel,storeOrderStatusTone,storeShippingDiscountReason} from "@/store/store-order-presentation";

import {useCallback,useRef,type ReactNode,type Ref} from "react";
import {useNFV} from "@/state/NFVContext";
import {useOrderAccess,type OrderAccess,type OrderMutation} from "@/store/store-order-access";
import {useOrderDetail} from "@/store/use-order-detail";
import {Button,DataState,Icon,MoneyLine,Status,Photo} from "@/components/UI";
import {StoreSection,StorePageHeading,StoreProductRow,StoreRecipientSummary,StoreSummaryAmounts,type StorePageNavigation} from "@/components/store/StorePrimitives";
import {useBuyAgain} from "@/store/use-buy-again";
import {money} from "@/lib/format";
import {BankTransferPanel} from "@/components/BankTransferPanel";
import {copyText} from "@/data/account-copy";
import {formatDateTime} from "@/lib/date-format";
import {storeCancellationReason,storeOrderAddressLine,storeOrderTotals} from "@/store/store-order-presentation";
import type {StoreOrder,StorePaymentMethod,StorePaymentStatus} from "@/store/store-order-model";
import type {Locale} from "@/types";
import {useSiteSettings} from "@/hooks/useSiteSettings";
import {contactPresentation} from "@/lib/contact-settings";

const COPY={
 vi:{qrHint:"Bạn có thể chuyển khoản trước theo mã QR bên dưới, hoặc thanh toán khi nhận hàng.",loading:"Đang tải đơn hàng…",failed:"Không thể tải đơn hàng",unknownMutation:"Kết quả thao tác chưa rõ. Thử lại để kiểm tra yêu cầu trước đó.",retry:"Thử lại",order:"Đơn hàng",products:"Sản phẩm",recipient:"Giao đến",summary:"Tổng kết",goods:"Giá trị sản phẩm",quotaValue:"Quyền lợi CSA",cashSubtotal:"Tiền hàng cần trả",shipping:"Phí giao",freeShipping:"Miễn phí theo quyền lợi CSA",cancel:"Hủy đơn",zeroReview:"Đơn hàng đã được gửi và đang chờ cửa hàng xác nhận.",contact:"Nếu cần thay đổi sau khi gửi đơn, hãy liên hệ cửa hàng",status:"Trạng thái đơn hàng",history:"Lịch sử",created:"Đã tạo",adminCreated:"Admin tạo đơn",confirmed:"Cửa hàng xác nhận",prepared:"Đã chốt số lượng",shippingStarted:"Bắt đầu giao",delivered:"Đã giao",cancelled:"Đã hủy",reason:"Lý do",paymentStatus:"Thanh toán",paymentMethod:"Hình thức thanh toán"},
 en:{qrHint:"You can pay in advance with the QR code below, or pay when you receive the order.",loading:"Loading order…",failed:"Order could not be loaded",unknownMutation:"The action result is unknown. Retry to check the previous request.",retry:"Try again",order:"Order",products:"Products",recipient:"Deliver to",summary:"Summary",goods:"Product value",quotaValue:"CSA benefit",cashSubtotal:"Cash goods subtotal",shipping:"Delivery",freeShipping:"Free with the active CSA benefit",cancel:"Cancel order",zeroReview:"Your order has been submitted and is awaiting store confirmation.",contact:"If you need a change after submitting, contact the store",status:"Order status",history:"History",created:"Created",adminCreated:"Created by admin",confirmed:"Store confirmed",prepared:"Quantities finalized",shippingStarted:"Delivery started",delivered:"Delivered",cancelled:"Cancelled",reason:"Reason",paymentStatus:"Payment",paymentMethod:"Payment method"},
};
export const PAYMENT_METHOD:Record<StorePaymentMethod,Record<Locale,string>>={bank_transfer:{vi:"Chuyển khoản",en:"Bank transfer"},cash:{vi:"Tiền mặt",en:"Cash"}};
export const PAYMENT_STATUS:Record<StorePaymentStatus,Record<Locale,string>>={not_required:{vi:"Không cần thanh toán",en:"No payment required"},unconfirmed:{vi:"Chưa thanh toán",en:"Not paid yet"},refunded:{vi:"Đã hoàn tiền",en:"Refunded"},received:{vi:"Đã thanh toán",en:"Paid"}};

type Props={
 access:OrderAccess;
 locale:Locale;
 initialOrder?:StoreOrder;
 onInitialOrderConsumed?:()=>void;
 onRetired?:(ownedFocus:boolean)=>void;
 returnTo?:"csa"|"orders"|StorePageNavigation;
 headingRef?:Ref<HTMLHeadingElement>;
};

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
 const {order,actions,addressNames,initialLoading,mutation}=detail;
 const {copyToClipboard}=useNFV();
 const copy=COPY[locale],settings=useSiteSettings(locale),contact=contactPresentation(settings);
 const share=access.mode==="share";
 const parent:StorePageNavigation=share?{href:`/store/${locale}`,label:locale==="vi"?"Cửa hàng":"Store"}:typeof returnTo==="object"?returnTo:returnTo==="csa"
  ?{href:`/account/${locale}?tab=csa#csa-points-history`,label:locale==="vi"?"Lịch sử điểm":"Points history"}
  :{href:`/account/${locale}?tab=orders`,label:locale==="vi"?"Đơn hàng của tôi":"My orders"};
 const buyAgain=useBuyAgain(locale,!!actions?.buyAgain,context.identity);
 const submit=(action:OrderMutation)=>void detail.submit(action);

 const busy=mutation?.status==="pending"?mutation.intent.action:"";
 const retryIntent=mutation?.status==="uncertain"||mutation?.status==="pending"&&mutation.replaying?mutation.intent:null;
 const unresolved=!!retryIntent;
 const state=detail.blocking?"loading":detail.status==="refreshing"?"ready":detail.status;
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
 const totals=storeOrderTotals(order),events=[{label:order.source==="admin"?copy.adminCreated:copy.created,time:order.placedAt},{label:copy.confirmed,time:order.confirmedAt},{label:copy.prepared,time:order.preparedAt},{label:copy.shippingStarted,time:order.shippingAt},{label:copy.delivered,time:order.deliveredAt},{label:locale==="vi"?"Đã nhận tiền":"Payment received",time:order.paymentReceivedAt},{label:copy.cancelled,time:order.cancelledAt}].filter(item=>item.time).sort((a,b)=>Date.parse(a.time!)-Date.parse(b.time!));
 const statusBadge=<Status status={storeOrderStatusTone(order.status)} label={storeOrderStatusLabel(order.status,locale)}/>;
 const deliveryDate=order.deliveryDate;
 const contactLine=(contact.phone||contact.email)&&<p className="store-order-contact">{copy.contact}: {contact.phone&&<a href={contact.phoneHref}>{contact.phone}</a>}{contact.phone&&contact.email?" · ":null}{contact.email&&<a href={`mailto:${contact.email}`}>{contact.email}</a>}</p>;
 const mutationError=unresolved?copy.unknownMutation:mutation?.status==="idle"&&mutation.failed?copy.failed:"";
 return <div className="container order-detail-page store-commerce" ref={onRetired?captureFocusOnDetach:undefined}>
  <StorePageHeading title={`${copy.order} ${order.referenceCode}`} locale={locale} parent={parent} headingRef={headingRef} titleAction={<button type="button" className="icon-btn" aria-label={locale==="vi"?"Sao chép mã đơn hàng":"Copy order code"} title={locale==="vi"?"Sao chép mã đơn hàng":"Copy order code"} onClick={()=>void copyToClipboard(order.referenceCode,detail.isViewCurrent)}><Icon name="copy" size={15}/></button>}/>
  <div className="store-order-flow">
   <StoreSection title={copy.status} className="store-order-status">
    <details className="store-order-history-toggle">
     <summary>
      <span className="store-order-current-status">
       {statusBadge}
       {events.at(-1)?.time&&<time dateTime={events.at(-1)!.time!}>{formatDateTime(events.at(-1)!.time!)}</time>}
      </span>
      <span className="store-history-control"><span className="store-history-expand">{locale==="vi"?"Xem lịch sử":"View history"}</span><span className="store-history-collapse">{locale==="vi"?"Thu gọn":"Collapse"}</span><Icon name="chev" size={14}/></span>
     </summary>
     <ol className="store-order-history" aria-label={copy.history}>{events.map(item=><li key={item.label}><span>{item.label}</span><time dateTime={item.time!}>{formatDateTime(item.time!)}</time></li>)}</ol>
    </details>
    <dl className="store-order-meta">
     <div className="store-info-row"><dt>{locale==="vi"?"Ngày giao hàng":"Delivery date"}</dt><dd><time dateTime={deliveryDate??undefined}>{deliveryDateLabel(deliveryDate)}</time></dd></div>
    </dl>
    {order.csa&&<div className="store-order-csa">
     <div className="store-order-round"><strong>{order.csa.round.name}</strong>{!share&&<a className="acc-text-link" href={`/account/csa-rounds/${order.csa.round.id}/${locale}`}>{detail.canReselect?(locale==="vi"?"Chọn lại":"Choose again"):(locale==="vi"?"Xem đợt CSA":"View CSA round")}</a>}</div>
     {order.csa.selection.state==="reselecting"&&order.csa.selection.reopenUntil&&<p className="store-status-note">{locale==="vi"?"Hạn chọn lại":"Choose again by"}: <time dateTime={order.csa.selection.reopenUntil}>{formatDateTime(order.csa.selection.reopenUntil)}</time></p>}
    </div>}
    {order.cancellationReason&&<p className="store-status-note"><strong>{copy.reason}:</strong> {storeCancellationReason(order.cancellationReason,locale)}</p>}
    {order.status==="pending_review"&&<><p className="store-status-note">{copy.zeroReview}</p>{contactLine}</>}
   </StoreSection>
   <StoreSection title={copy.recipient} className="store-order-address"><StoreRecipientSummary name={order.shippingAddress.recipientName} phone={order.shippingAddress.phoneNumber} address={storeOrderAddressLine(order.shippingAddress,addressNames)}/></StoreSection>
   <StoreSection title={copy.products} className="store-order-products">{order.lines.map(line=><StoreProductRow key={line.id} name={line.name} image={<Photo src={line.imageUrl??undefined} alt={line.name} locale={locale}/>} meta={storeOrderLineChanged(line)?`${storeOrderLineLabel(line,locale,true)} → ${storeOrderLineLabel(line,locale)}`:storeOrderLineLabel(line,locale)} amount={storeOrderLineChanged(line)?`${money(storeOrderLineAmount(line,true))} → ${money(storeOrderLineAmount(line))}`:money(storeOrderLineAmount(line))} actions={line.quotaQuantity>0?<span className="store-csa-usage">{locale==="vi"?`Dùng ${line.quotaUnits} điểm CSA`:`Use ${line.quotaUnits} CSA points`}</span>:undefined}/>)}</StoreSection>
   <StoreSection title={locale==="vi"?"Đơn hàng của bạn":"Your order"} className="store-order-payment store-summary">
    <StoreSummaryAmounts totalLabel={locale==="vi"?"Tổng đơn hàng":"Order total"} locale={locale} goods={money(totals.goodsValueVnd)} shipping={totals.shippingFeeVnd===0?(locale==="vi"?"Miễn phí":"Free"):money(totals.shippingFeeVnd)} benefit={totals.quotaValueVnd>0?`−${money(totals.quotaValueVnd)}`:undefined} total={storeOrderTotalChanged(order)?`${money(order.orderedTotalVnd)} → ${money(totals.totalVnd)}`:money(totals.totalVnd)}/>
    {order.shippingDiscountReason&&<p className="sm muted">{storeShippingDiscountReason(order.shippingDiscountReason,locale)}</p>}
    {order.paymentQr&&<p className="store-status-note">{copy.qrHint}</p>}
    {order.paymentQr&&<BankTransferPanel appearance="store" payment={{bankBin:order.paymentQr.bankBin,bankName:order.paymentQr.bankName,accountNumber:order.paymentQr.accountNumber,accountName:order.paymentQr.accountName,transferContent:order.paymentQr.transferContent,amount:order.paymentQr.amountVnd,qr:order.paymentQr.qr}}
      formatAmount={amount=>money(amount)}
      labels={{bank:copyText(locale,"csa.bank"),account:copyText(locale,"csa.accountNumber"),name:copyText(locale,"csa.accountName"),content:copyText(locale,"csa.transferContent"),amount:copyText(locale,"csa.paymentAmount"),copyAccount:copyText(locale,"csa.copyAccountNumber"),copyContent:copyText(locale,"csa.copyTransferContent"),copied:copyText(locale,"csa.copied"),qrAlt:copyText(locale,"csa.qrAlt"),qrFailed:copyText(locale,"csa.qrUnavailable")}}/>}
    <div className="store-order-payment-state">
     {order.paymentMethod&&<MoneyLine label={copy.paymentMethod} value={PAYMENT_METHOD[order.paymentMethod][locale]}/>}
     <MoneyLine label={copy.paymentStatus} value={PAYMENT_STATUS[order.paymentStatus][locale]}/>
    </div>
    {(actions.cancel||unresolved||actions.buyAgain)&&<div className="store-order-actions">
     {!unresolved&&actions.cancel&&<Button variant="outline" loading={busy==="cancel"} disabled={!!busy||!detail.canMutate} onClick={()=>submit("cancel")}>{copy.cancel}</Button>}
     {unresolved&&retryIntent&&<Button loading={!!busy} disabled={!!busy||!detail.canMutate} onClick={()=>submit(retryIntent.action)}>{copy.retry}</Button>}
     {actions.buyAgain&&<Button variant="outline" className="store-buy-again" loading={!!buyAgain.busy} disabled={!!buyAgain.busy} onClick={()=>void buyAgain.start(order.id,detail.isViewCurrent)}><Icon name="refresh" size={15}/>{locale==="vi"?"Mua lại":"Buy again"}</Button>}
    </div>}
    {buyAgain.error&&<div className="callout" role="alert">{buyAgain.error} {buyAgain.chooseAgain&&<a className="inline-link" href={`/store/${locale}`}>{locale==="vi"?"Chọn lại ở Cửa hàng":"Choose products in the Store"}</a>}</div>}
    {state==="error"?<DataState kind="error" title={copy.failed} action={{label:copy.retry,onClick:()=>void detail.retry()}}/>:mutationError&&<p className="help-error" role="alert">{mutationError}</p>}
   </StoreSection>
  </div>
 </div>;
}
