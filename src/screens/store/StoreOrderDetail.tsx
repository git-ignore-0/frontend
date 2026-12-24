"use client";
import {deliveryDateLabel} from "@/store/store-delivery";
import {STORE_COPY} from "@/data/store-copy";
import {storeOrderAddressLine,storeOrderTotals,storeOrderLineLabel,storeOrderLineAmount,storeOrderLineChanged,storeOrderLineAdded,storeOrderLineNote,storeOrderLineRemoved,storeOrderStatusView,storeOrderTimeline,storeOrderDiscountLabel,storeOrderTotalLabel,storeShippingDiscountReason,storeReturnNote} from "@/store/store-order-presentation";

import {useCallback,useRef,type ReactNode,type Ref} from "react";
import {useNFV} from "@/state/NFVContext";
import {useOrderAccess,type OrderAccess,type OrderMutation} from "@/store/store-order-access";
import {useOrderDetail} from "@/store/use-order-detail";
import {Button,DataState,Icon,MoneyLine,Photo} from "@/components/UI";
import {StoreSection,StorePageHeading,StoreProductRow,StoreRecipientSummary,StoreSummaryAmounts,type StorePageNavigation} from "@/components/store/StorePrimitives";
import {useBuyAgain} from "@/store/use-buy-again";
import {money} from "@/lib/format";
import {StoreOrderStatusCard} from "@/components/store/StoreOrderStatusCard";
import {StoreReturnRequest} from "@/components/store/StoreReturnRequest";
import {BankTransferPanel} from "@/components/BankTransferPanel";
import {copyText} from "@/data/account-copy";
import {formatDateTime} from "@/lib/date-format";
import type {StoreOrder,StorePaymentMethod,StorePaymentStatus} from "@/store/store-order-model";
import type {Locale} from "@/types";
import {useSiteSettings} from "@/hooks/useSiteSettings";
import {contactPresentation} from "@/lib/contact-settings";

const COPY={
 vi:{qrHint:"Bạn có thể chuyển khoản trước theo mã QR bên dưới, hoặc thanh toán khi nhận hàng.",loading:"Đang tải đơn hàng…",failed:"Không thể tải đơn hàng",unknownMutation:"Kết quả thao tác chưa rõ. Thử lại để kiểm tra yêu cầu trước đó.",retry:"Thử lại",order:"Đơn hàng",products:"Sản phẩm",recipient:"Giao đến",orderNote:"Ghi chú đơn hàng",cancel:"Hủy đơn",contact:"Nếu cần thay đổi sau khi gửi đơn, hãy liên hệ cửa hàng",status:"Trạng thái đơn hàng",timelineLabels:{stages:"Các giai đoạn đơn hàng",timeline:"Các mốc thời gian",show:"Xem các mốc thời gian",hide:"Ẩn các mốc thời gian"},adjustedTitle:"Cửa hàng đã điều chỉnh số lượng",adjustmentNote:(lower:boolean,from:string,to:string)=>`Tổng đơn ${lower?`giảm từ ${from} xuống ${to}`:`tăng từ ${from} lên ${to}`}.`,adjusted:"Đã điều chỉnh",ordered:"Lúc đặt",paymentStatus:"Thanh toán",paymentMethod:"Hình thức thanh toán"},
 en:{qrHint:"You can pay in advance with the QR code below, or pay when you receive the order.",loading:"Loading order…",failed:"Order could not be loaded",unknownMutation:"The action result is unknown. Retry to check the previous request.",retry:"Try again",order:"Order",products:"Products",recipient:"Deliver to",orderNote:"Order note",cancel:"Cancel order",contact:"If you need a change after submitting, contact the store",status:"Order status",timelineLabels:{stages:"Order stages",timeline:"Order timeline",show:"View timeline",hide:"Hide timeline"},adjustedTitle:"The store adjusted the quantities",adjustmentNote:(lower:boolean,from:string,to:string)=>`The total ${lower?"decreased":"increased"} from ${from} to ${to}.`,adjusted:"Adjusted",ordered:"As ordered",paymentStatus:"Payment",paymentMethod:"Payment method"},
};
const PAYMENT_METHOD:Record<StorePaymentMethod,Record<Locale,string>>={bank_transfer:{vi:"Chuyển khoản",en:"Bank transfer"},cash:{vi:"Tiền mặt",en:"Cash"}};
const PAYMENT_STATUS:Record<StorePaymentStatus,Record<Locale,string>>={not_required:{vi:"Không cần thanh toán",en:"No payment required"},unconfirmed:{vi:"Chưa thanh toán",en:"Not paid yet"},refunded:{vi:"Đã hoàn tiền",en:"Refunded"},received:{vi:"Đã thanh toán",en:"Paid"}};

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
 const totals=storeOrderTotals(order),paymentStatusText=PAYMENT_STATUS[order.paymentStatus][locale]+(order.paymentStatus==="received"&&order.paymentReceivedAt?` · ${formatDateTime(order.paymentReceivedAt)}`:""),statusView=storeOrderStatusView(order,locale),timeline=storeOrderTimeline(order,locale);
 const totalChanged=order.orderedTotalVnd!==order.totalVnd;
 const deliveryDate=order.deliveryDate;
 const returnNote=storeReturnNote(order,locale);
 const contactLine=(contact.phone||contact.email)&&<p className="store-order-contact">{copy.contact}: {contact.phone&&<a href={contact.phoneHref}>{contact.phone}</a>}{contact.phone&&contact.email?" · ":null}{contact.email&&<a href={`mailto:${contact.email}`}>{contact.email}</a>}</p>;
 const mutationError=unresolved?copy.unknownMutation:mutation?.status==="idle"&&mutation.failed?copy.failed:"";
 return <div className="container order-detail-page store-commerce" ref={onRetired?captureFocusOnDetach:undefined}>
  <StorePageHeading title={`${copy.order} ${order.referenceCode}`} locale={locale} parent={parent} headingRef={headingRef} titleAction={<button type="button" className="icon-btn" aria-label={locale==="vi"?"Sao chép mã đơn hàng":"Copy order code"} title={locale==="vi"?"Sao chép mã đơn hàng":"Copy order code"} onClick={()=>void copyToClipboard(order.referenceCode,detail.isViewCurrent)}><Icon name="copy" size={15}/></button>}/>
  <div className="store-order-flow">
   <StoreSection title={copy.status} className="store-order-status">
    <StoreOrderStatusCard view={statusView} timeline={timeline} labels={copy.timelineLabels}>
     <div className="store-order-status-payment"><MoneyLine label={copy.paymentStatus} value={paymentStatusText}/></div>
    </StoreOrderStatusCard>
    <dl className="store-order-meta">
     <div className="store-info-row"><dt>{locale==="vi"?"Ngày giao hàng":"Delivery date"}</dt><dd><time dateTime={deliveryDate??undefined}>{deliveryDateLabel(deliveryDate)}</time></dd></div>
    </dl>
    {order.csa&&<div className="store-order-csa">
     <div className="store-order-round"><strong>{order.csa.round.name}</strong>{!share&&<a className="acc-text-link" href={`/account/csa-rounds/${order.csa.round.id}/${locale}`}>{detail.canReselect?(locale==="vi"?"Chọn lại":"Choose again"):(locale==="vi"?"Xem đợt CSA":"View CSA round")}</a>}</div>
     {order.csa.selection.state==="reselecting"&&order.csa.selection.reopenUntil&&<p className="store-status-note">{locale==="vi"?"Hạn chọn lại":"Choose again by"}: <time dateTime={order.csa.selection.reopenUntil}>{formatDateTime(order.csa.selection.reopenUntil)}</time></p>}
    </div>}
    {returnNote&&<p className={order.returnRequest?.status==="rejected"?"store-order-status-reason":"store-status-note"} role="status">{returnNote}</p>}
    {order.status==="pending_review"&&contactLine}
   </StoreSection>
   <StoreSection title={copy.recipient} className="store-order-address"><StoreRecipientSummary name={order.shippingAddress.recipientName} phone={order.shippingAddress.phoneNumber} address={storeOrderAddressLine(order.shippingAddress,addressNames)}/></StoreSection>
   {order.customerNote&&<StoreSection title={copy.orderNote} className="store-order-note"><p className="store-order-note-body">{order.customerNote}</p></StoreSection>}
   <StoreSection title={copy.products} className="store-order-products">
    {totalChanged&&<div className="store-order-adjustment" role="status">
     <strong>{copy.adjustedTitle}</strong>
     <span>{copy.adjustmentNote(order.totalVnd<order.orderedTotalVnd,money(order.orderedTotalVnd),money(order.totalVnd))}</span>
    </div>}
    {order.lines.map(line=>{
     const note=storeOrderLineNote(line,locale),removed=storeOrderLineRemoved(line);
     // A Product added while preparing has no ordered figure to compare with.
     const changed=storeOrderLineChanged(line)&&!storeOrderLineAdded(line);
     const ordered=storeOrderLineLabel(line,locale,true);
     return <StoreProductRow key={line.id} name={line.name}
      image={<Photo src={line.imageUrl??undefined} alt={line.name} locale={locale}/>}
      meta={removed
       ?<><del>{ordered}</del><span className="store-product-adjusted">{note}</span></>
       :<>{storeOrderLineLabel(line,locale)}{(note||changed)&&<span className="store-product-adjusted">{note??`${copy.adjusted} · ${copy.ordered} ${ordered}`}</span>}</>}
      amount={money(storeOrderLineAmount(line))}
      previous={changed?{amount:money(storeOrderLineAmount(line,true)),label:copy.ordered}:undefined}
      actions={line.quotaQuantity>0?<span className="store-csa-usage">{locale==="vi"?`Dùng ${line.quotaUnits} điểm CSA`:`Use ${line.quotaUnits} CSA points`}</span>:undefined}/>;
    })}
   </StoreSection>
   <StoreSection title={locale==="vi"?"Đơn hàng của bạn":"Your order"} className="store-order-payment store-summary">
    <StoreSummaryAmounts variant="order" locale={locale} totalLabel={storeOrderTotalLabel(order,locale)}
     goods={money(totals.goodsValueVnd)}
     benefit={totals.quotaValueVnd>0?`−${money(totals.quotaValueVnd)}`:undefined}
     discountLabel={storeOrderDiscountLabel(order.couponTerms,locale)} discountCode={order.couponCode??undefined}
     discount={order.couponCode?(totals.discountVnd>0?`−${money(totals.discountVnd)}`:money(0)):undefined}
     shipping={totals.shippingFeeVnd===0?(locale==="vi"?"Miễn phí":"Free"):money(totals.shippingFeeVnd)}
     total={money(totals.totalVnd)}/>
    {order.shippingDiscountReason&&<p className="sm muted">{storeShippingDiscountReason(order.shippingDiscountReason,locale)}</p>}
    {(order.paymentMethod||order.paymentQr)&&<div className="store-order-payment-state">
     {order.paymentMethod&&<MoneyLine label={copy.paymentMethod} value={PAYMENT_METHOD[order.paymentMethod][locale]}/>}
     {order.paymentQr&&<p className="store-order-qr-hint">{copy.qrHint}</p>}
     {order.paymentQr&&<BankTransferPanel appearance="store" payment={{bankBin:order.paymentQr.bankBin,bankName:order.paymentQr.bankName,accountNumber:order.paymentQr.accountNumber,accountName:order.paymentQr.accountName,transferContent:order.paymentQr.transferContent,amount:order.paymentQr.amountVnd,qr:order.paymentQr.qr}}
       formatAmount={amount=>money(amount)}
       labels={{bank:copyText(locale,"csa.bank"),account:copyText(locale,"csa.accountNumber"),name:copyText(locale,"csa.accountName"),content:copyText(locale,"csa.transferContent"),amount:copyText(locale,"csa.paymentAmount"),copyAccount:copyText(locale,"csa.copyAccountNumber"),copyContent:copyText(locale,"csa.copyTransferContent"),copied:copyText(locale,"csa.copied"),qrAlt:copyText(locale,"csa.qrAlt"),qrFailed:copyText(locale,"csa.qrUnavailable")}}/>}
    </div>}
    {(actions.cancel||unresolved||actions.buyAgain)&&<div className="store-order-actions">
     {!unresolved&&actions.cancel&&<Button variant="outline" loading={busy==="cancel"} disabled={!!busy||!detail.canMutate} onClick={()=>submit("cancel")}>{copy.cancel}</Button>}
     {unresolved&&retryIntent&&<Button loading={!!busy} disabled={!!busy||!detail.canMutate} onClick={()=>submit(retryIntent.action)}>{copy.retry}</Button>}
     {actions.buyAgain&&<Button variant="outline" className="store-buy-again" loading={!!buyAgain.busy} disabled={!!buyAgain.busy} onClick={()=>void buyAgain.start(order.id,detail.isViewCurrent)}><Icon name="refresh" size={15}/>{locale==="vi"?"Mua lại":"Buy again"}</Button>}
    </div>}
    {access.mode==="owner"&&order.allowedActions.includes("request_return")&&<StoreReturnRequest locale={locale} orderId={order.id} isCurrent={detail.isViewCurrent} onChanged={()=>void detail.retry()}/>}
    {buyAgain.error&&<div className="callout" role="alert">{buyAgain.error} {buyAgain.chooseAgain&&<a className="inline-link" href={`/store/${locale}`}>{locale==="vi"?"Chọn lại ở Cửa hàng":"Choose products in the Store"}</a>}</div>}
    {state==="error"?<DataState kind="error" title={copy.failed} action={{label:copy.retry,onClick:()=>void detail.retry()}}/>:mutationError&&<p className="help-error" role="alert">{mutationError}</p>}
   </StoreSection>
  </div>
 </div>;
}
