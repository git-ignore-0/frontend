"use client";

import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {StoreSection,StorePageHeading,StoreProductRow,StoreRecipientSummary,StoreSummaryAmounts} from "@/components/store/StorePrimitives";
import {StoreWeightInput} from "@/components/store/StoreWeightInput";
import {SideDrawer} from "@/components/overlays/OverlayPrimitives";
import {Button,DataState,Icon,MoneyLine,Photo,Quantity} from "@/components/UI";
import {DiscountCodeField} from "@/components/DiscountCodeField";
import {VOUCHER_COPY,couponErrorMessage} from "@/lib/voucher-copy";
import {useNFV} from "@/state/NFVContext";
import {useAuth} from "@/auth/AuthProvider";
import {isUnauthorized} from "@/auth/auth-service";
import {siteAccountHref,siteAuthHref,siteLogoutHref} from "@/auth/site-auth";
import {copyText} from "@/data/account-copy";
import {STORE_COPY} from "@/data/store-copy";
import {readBuyAgain,saveBuyAgain,clearBuyAgain,updateBuyAgain,reviewBuyAgainProducts,type BuyAgainSession} from "@/store/buy-again-session";
import {capturePageSession,GUEST_SESSION_BINDING,isPageSessionCurrent} from "@/auth/public-session-context";
import {buyAgainMessage} from "@/store/use-buy-again";
import {prepareBuyAgain,type BuyAgainLine,type StoreCheckoutQuote} from "@/store/store-order-service";
import {useStoreSession} from "@/store/use-store-session";
import {formatStoreWeightInput,formatStoreWeightKg,formatUnitSize,storeWeightAvailability,storeWeightQuantityError} from "@/store/store-format";
import {money} from "@/lib/format";
import {StoreDeliveryDates,DELIVERY_COPY} from "@/components/store/StoreDeliveryDates";
import {deliveryDateLabel} from "@/store/store-delivery";
import {useCheckoutDelivery} from "@/store/use-checkout-delivery";
import {csaHundredths} from "../lib/csa-units.ts";
import {getSupportedShippingAreas} from "@/account/shipping-service";
import type {SupportedShippingProvince} from "@/account/shipping-address-model";
import {EMPTY_SHIPPING_ADDRESS,reviewGuestBuyer,type ShippingAddressDraft} from "@/account/shipping-address-model";
import {formatVietnamPhone,normalizeVietnamPhone} from "@/lib/phone-number";
import {ShippingAddressRequiredDialog} from "@/components/account/ShippingAddressRequiredDialog";
import {GuestBuyerFields} from "@/components/account/GuestBuyerFields";
import {buildStoreQuote,checkoutPayload,matchesCheckoutEstimate} from "@/store/store-quote";
import {createStoreCheckout,getShippingQuote,getStoreQuota,storeOrderHref} from "@/store/store-order-service";
import {readCheckoutIntent,pendingCheckoutOwner,saveCheckoutIntent,clearCheckoutIntent,checkoutSignInOwner,requireCheckoutSignIn,clearCheckoutSignIn,checkoutDefinitelyRejected,checkoutRequoteReason,type StoreCheckoutIntent} from "@/store/checkout-intent";
import {isStorePurchaseQuantity,storePurchaseBounds,STORE_MAX_ORDER_LINES} from "@/store/store-limits";
import {STORE_COMMERCE_VERSION,STORE_SALE_CONFIGURATION_VERSION} from "@/store/store-contract";
import type {StoreProductCard} from "@/store/store-model";
import {parseStoreWeightKg,storeLineSubtotalExactVnd,storeWeightSeparator} from "@/store/store-quantity";
import {acknowledgeCartSaleConfiguration,cartAfterCheckout,hasPendingCartWeightEdit,isPendingCartWeightDraft,recordCartSaleConflict as recordSaleConflict,saleConfigurationConflict} from "@/store/cart-checkout";
import {AccountApiError} from "@/account/account-api";
import type {Address} from "@/types";
import {checkoutAddressHref,checkoutContinuationForRoute,checkoutDestination,checkoutHasResume,checkoutRequiresMember,checkoutRestartHref,checkoutResumeHref,clearCheckoutResume,clearCheckoutContinuation,continuationBuyAgain,saveCheckoutContinuation,updateCheckoutContinuation,type CheckoutContinuation,type StoreContinuationDraft} from "@/account/checkout-continuation";
import {CHECKOUT_CONTINUATION_COPY} from "@/data/checkout-continuation-copy";

const COPY={
 vi:{cart:"Giỏ đi chợ",close:"Đóng giỏ hàng",empty:"Chiếc giỏ đang trống",emptyBody:"Chọn nông sản để thêm vào giỏ hàng.",explore:"Khám phá nông sản",remove:"Xóa",goods:"Tiền hàng",checkout:"Tiến hành đặt hàng",continue:"Tiếp tục mua sắm",unavailable:"Sản phẩm không còn bán",refreshing:"Đang làm mới sản phẩm…",refreshError:"Chưa thể làm mới sản phẩm",out:"Hết hàng",priceChanged:"Giá vừa được cập nhật.",stockChanged:"Số lượng có thể mua vừa thay đổi.",acknowledge:"Dùng thông tin mới",title:"Đặt nông sản",recipient:"Giao đến",editAddress:"Sửa địa chỉ",quota:"Dùng quyền lợi CSA",quotaPoints:"Dùng {points} điểm CSA",quotaPartial:"còn trả",quotaInsufficient:"Chưa đủ quyền lợi CSA, thanh toán bằng tiền",quotaUsed:"CSA thanh toán",cash:"Tiền hàng cần trả",shipping:"Phí giao",freeShipping:"Miễn phí giao kèm CSA",total:"Tổng đơn hàng",confirm:"Tiếp tục",acceptQuote:"Xác nhận thông tin mới",loading:"Đang tải thông tin đơn hàng…",unsupported:"Khu vực này chưa được hỗ trợ giao hàng.",addressRequired:"Vui lòng bổ sung địa chỉ giao hàng trong Tài khoản.",addressLoading:"Đang tải địa chỉ giao hàng…",addressError:"Chưa thể tải địa chỉ giao hàng.",retry:"Thử lại",changed:"Dữ liệu đơn hàng vừa thay đổi. Hãy kiểm tra lại và xác nhận lần nữa.",priceRequote:"Giá sản phẩm vừa thay đổi. Hãy kiểm tra và xác nhận thông tin mới.",stockRequote:"Tồn kho vừa thay đổi. Hãy kiểm tra và xác nhận số lượng mới.",quotaRequote:"Quota khả dụng vừa thay đổi. Hãy kiểm tra và xác nhận phân bổ mới.",addressRequote:"Địa chỉ giao hàng vừa thay đổi. Hãy kiểm tra và xác nhận địa chỉ mới.",totalRequote:"Phí giao hoặc tổng tiền vừa thay đổi. Hãy kiểm tra và xác nhận tổng mới.",paymentUnavailable:"Cửa hàng tạm chưa nhận chuyển khoản. Vui lòng thử lại sau.",failed:"Không thể tạo đơn. Vui lòng thử lại.",loadFailed:"Chưa thể tải dữ liệu checkout.",tooManyProducts:`Giỏ hàng tối đa ${STORE_MAX_ORDER_LINES} sản phẩm khác nhau. Vui lòng xóa bớt để tiếp tục.`},
 en:{cart:"Shopping cart",close:"Close cart",empty:"Your cart is empty",emptyBody:"Choose farm products to add to your cart.",explore:"Explore products",remove:"Remove",goods:"Items subtotal",checkout:"Proceed to checkout",continue:"Continue shopping",unavailable:"Product is no longer available",refreshing:"Refreshing product…",refreshError:"Product could not be refreshed",out:"Out of stock",priceChanged:"The price was updated.",stockChanged:"Available stock was updated.",acknowledge:"Use updated details",title:"Order farm products",recipient:"Deliver to",editAddress:"Edit address",quota:"Use CSA benefit",quotaPoints:"Use {points} CSA points",quotaPartial:"remaining",quotaInsufficient:"Insufficient CSA benefit; pay in cash",quotaUsed:"Covered by CSA",cash:"Cash goods subtotal",shipping:"Delivery fee",freeShipping:"Free delivery with CSA",total:"Order total",confirm:"Continue",acceptQuote:"Confirm updated details",loading:"Loading order details…",unsupported:"This delivery area is not supported.",addressRequired:"Add a delivery address in Account before checkout.",addressLoading:"Loading delivery address…",addressError:"The delivery address could not be loaded.",retry:"Try again",changed:"Order data just changed. Review it and confirm again.",priceRequote:"A product price changed. Review and confirm the updated details.",stockRequote:"Stock changed. Review and confirm the updated availability.",quotaRequote:"Available quota changed. Review and confirm the updated allocation.",addressRequote:"The delivery address changed. Review and confirm the updated address.",totalRequote:"The delivery fee or total changed. Review and confirm the updated total.",paymentUnavailable:"Bank transfers are temporarily unavailable. Please try again later.",failed:"The order could not be created. Try again.",loadFailed:"Checkout data could not be loaded.",tooManyProducts:`Your cart can contain up to ${STORE_MAX_ORDER_LINES} different products. Remove some products to continue.`},
};

const SALE_CHANGE_COPY={
 vi:{configuration:"Cấu hình bán đã thay đổi. Vui lòng kiểm tra lại quy cách, số lượng và CSA.",retail:"Chỉ bán lẻ.",points:"điểm CSA mỗi phần"},
 en:{configuration:"The sale configuration changed. Review the selling unit, quantity and CSA settings.",retail:"Retail only.",points:"CSA points per selling unit"},
};

function isSaleConfigurationChange(reason:unknown){
 return reason==="sale_mode_changed"||reason==="sale_configuration_changed";
}

function saleConfigurationNotice(product:StoreProductCard,locale:"vi"|"en"){
 const copy=SALE_CHANGE_COPY[locale],group=product.csa_quota_group;
 return `${copy.configuration} ${group?`${group.name} · ${new Intl.NumberFormat(locale).format(group.cost)} ${copy.points}.`:copy.retail}`;
}

export function CartDrawer(){
 const {data,ui,storeAvailability,cartHydrated,patch,setUI,updateCart,setCartWeight,acknowledgeCartProduct,retryCartProduct,beginCheckout}=useNFV();
 if(!ui.cartOpen)return null;
 const copy=COPY[ui.locale],storeCopy=STORE_COPY[ui.locale];
 // Keep invalid edits available to correct when the drawer is closed from checkout.
 const setWeightDraft=(id:string,value:string)=>setUI(current=>({...current,
  cartWeightDrafts:{...current.cartWeightDrafts,[id]:{value,locale:ui.locale}},
 }));
 const rows=Object.entries(ui.cart).map(([id,{quantity,saleMode}])=>{
  const product=data.storeProducts[id],verified=storeAvailability[id],byWeight=saleMode==="weight";
  const available=verified===null?0:verified??product?.available_quantity??0;
  const bounds=product?storePurchaseBounds(product,verified):{min:1,max:0};
  const draft=ui.cartWeightDrafts?.[id],pendingDraft=byWeight&&!!draft&&isPendingCartWeightDraft(draft,quantity);
  const draftGrams=pendingDraft?parseStoreWeightKg(draft.value,draft.locale):quantity;
  const value=pendingDraft?draft.value.replace(storeWeightSeparator(draft.locale),storeWeightSeparator(ui.locale)):
   draft?.locale===ui.locale?draft.value:formatStoreWeightInput(quantity,ui.locale);
  const modeMatches=!!product&&(product.sale_mode??"unit")===saleMode;
  const modeChanged=ui.cartProductState[id]==="sale_mode_changed"||!!product&&!modeMatches;
  const state=modeChanged?"sale_mode_changed":verified===null||!modeMatches?"unavailable":ui.cartProductState[id];
  const amount=product&&modeMatches&&!modeChanged?storeLineSubtotalExactVnd(saleMode,quantity,product.retail_price_vnd):BigInt(0);
  return {id,quantity,product,byWeight,bounds,state,available,value,pendingDraft,draftGrams,amount,notice:ui.cartProductNotice[id]};
 });
 const tooManyProducts=rows.length>STORE_MAX_ORDER_LINES;
 const checking=!cartHydrated||rows.some(row=>row.state==="loading");
 const subtotal=rows.reduce((sum,row)=>sum+row.amount,BigInt(0));
 const blocked=tooManyProducts||rows.some(row=>row.state!=="ready"||!!row.notice||
  !isStorePurchaseQuantity(row.quantity,row.bounds)||row.pendingDraft);
 return <SideDrawer title={`${copy.cart} (${rows.length})`} closeLabel={copy.close} onClose={()=>patch({cartOpen:false})} className="cart-overlay">
  <fieldset className="store-cart-fields" disabled={ui.checkoutLocked}>
  {rows.length?<><div className="drawer-body">{rows.map(row=>{
   const p=row.product,ready=row.state==="ready";
   let stockMessage="";
   if(row.byWeight){
    const issue=row.draftGrams===null?storeCopy.weightInvalid:
     row.bounds.max>0?storeWeightQuantityError(row.draftGrams,row.bounds,ui.locale):"";
    stockMessage=issue||storeWeightAvailability(row.bounds,row.available,ui.locale);
   }else if(row.bounds.max===0)stockMessage=copy.out;
   else if(row.quantity>row.bounds.max)stockMessage=storeCopy.reduceQuantity.replace("{count}",String(row.bounds.max));
   else if(row.notice==="stock_changed")stockMessage=copy.stockChanged;
   const priceMessage=row.notice==="price_changed"?copy.priceChanged:"";
   const configurationMessage=p&&row.notice==="sale_configuration_changed"?saleConfigurationNotice(p,ui.locale):"";
   const readyMessage=[stockMessage,priceMessage,configurationMessage].filter(Boolean).join(" ");
   const unavailable=!p||row.state==="unavailable"||row.state==="sale_mode_changed";
   const message=row.state==="sale_mode_changed"?STORE_COPY[ui.locale].saleModeChanged:unavailable?copy.unavailable:row.state==="error"?copy.refreshError:
    row.state==="loading"?copy.refreshing:readyMessage;
   const messageId=message?`cart-availability-${row.id}`:undefined;
   return <div className="drawer-item" data-cart-row={row.id} key={row.id}><div className="drawer-thumb"><Photo src={p?.primary_image?.url} alt={p?.name??row.id} locale={ui.locale}/></div><div>
    <div className="flex" style={{alignItems:"start",gap:5}}><div className="grow">
     <div className="item-name">{p?.name??row.id}</div>{p&&row.state!=="sale_mode_changed"&&<div className="item-meta">{row.byWeight?`${money(p.retail_price_vnd)}/kg`:`${formatUnitSize(p.unit_size)} ${p.unit_label} · ${money(p.retail_price_vnd)}`}</div>}
     <div className="cart-availability">
      <span className="cart-availability-space" aria-hidden="true">{copy.refreshing}</span>
      {!unavailable&&readyMessage&&<span className="cart-availability-space" aria-hidden="true">{readyMessage}</span>}
      <span id={messageId} className={row.byWeight&&ready&&!row.pendingDraft&&!priceMessage&&!configurationMessage&&isStorePurchaseQuantity(row.quantity,row.bounds)?"muted":"help-error"} role="status">{message}</span>
     </div>
     {row.state==="error"&&<Button small variant="plain" onClick={()=>retryCartProduct(row.id)}>{copy.retry}</Button>}
     {ready&&row.bounds.max>0&&row.notice&&<Button small variant="plain" onClick={()=>acknowledgeCartProduct(row.id)}>{copy.acknowledge}</Button>}
    </div><button type="button" className="remove-link" aria-describedby={messageId} onClick={()=>updateCart(row.id,-row.quantity)}>{copy.remove}</button></div>
    {p&&row.state!=="sale_mode_changed"&&(!row.byWeight||row.state!=="unavailable")&&<div className={row.byWeight?"drawer-row-bottom store-weight-row":"drawer-row-bottom"}>{row.byWeight?
     <StoreWeightInput id={`cart-weight-${row.id}`} value={row.value} locale={ui.locale} describedBy={messageId}
      disabled={!ready||row.bounds.max===0} invalid={row.pendingDraft||(ready&&!isStorePurchaseQuantity(row.quantity,row.bounds))}
      onChange={value=>{
       setWeightDraft(row.id,value);
       const grams=parseStoreWeightKg(value,ui.locale);
       if(ready&&grams!==null&&isStorePurchaseQuantity(grams,row.bounds))setCartWeight(row.id,grams);
      }}/>:
     <Quantity id={p.name} min={0} max={ready?row.bounds.max:0} count={row.quantity} describedBy={messageId} locale={ui.locale} onMinus={()=>updateCart(row.id,-1)} onPlus={()=>updateCart(row.id,1)}/>}
     <strong>{row.pendingDraft?"—":money(row.amount)}</strong></div>}
   </div></div>;
  })}</div><div className="drawer-foot">
    {tooManyProducts&&<p className="help-error" role="alert">{copy.tooManyProducts}</p>}
    <MoneyLine label={copy.goods} value={rows.some(row=>row.pendingDraft)?"—":money(subtotal)}/>
    <Button style={{width:"100%"}} loading={checking} disabled={blocked||checking} aria-label={copy.checkout} onClick={beginCheckout}>{copy.checkout} <Icon name="arrow" size={17}/></Button>
    <Button variant="plain" style={{width:"100%"}} onClick={()=>patch({cartOpen:false})}>{copy.continue}</Button>
  </div></>:<div className="drawer-body cart-empty"><DataState kind={checking?"loading":"empty"} icon="bag" title={checking?copy.refreshing:copy.empty} description={checking?undefined:copy.emptyBody} action={checking?undefined:{label:copy.explore,onClick:()=>patch({cartOpen:false})}}/></div>}
 </fieldset></SideDrawer>;
}

type Guest=ShippingAddressDraft;
const EMPTY=EMPTY_SHIPPING_ADDRESS;
const GUEST_DRAFT="nfv_store_checkout_guest_v1";
function storeMembershipFrozenMessage(locale:"vi"|"en"){return locale==="vi"?"Gói CSA đã đóng băng. Bạn vẫn có thể xem và xử lý các đợt CSA cũ trong My CSA; hãy đăng ký gói mới để tiếp tục dùng quyền lợi khi mua hàng.":"Your CSA membership is frozen. You can still view and manage previous CSA rounds in My CSA; register a new membership to use benefits for store purchases.";}
function voucherMessage(error:unknown,locale:"vi"|"en"){
 const c=VOUCHER_COPY[locale],code=error instanceof AccountApiError?error.code:"";
 if(code.startsWith("coupon_"))return couponErrorMessage(code,locale);
 const messages:Record<string,string>={store_phone_invalid:COPY[locale].addressRequote};
 return Object.prototype.hasOwnProperty.call(messages,code)?messages[code]:c.failed;
}
function matchesShippingAddress(quote:StoreCheckoutQuote,address:Address|null){
 if(!address?.shippingAddressVersion||address.shippingAddressVersion!==quote.shippingAddressVersion||!address.updatedAt||!quote.shippingAddressUpdatedAt)return false;
 const left=address.updatedAt,right=quote.shippingAddressUpdatedAt;
 // Normalize equivalent offsets without dropping the backend's microseconds.
 const fraction=(value:string)=>(/\.(\d{1,6})(?:Z|[+-]\d{2}:\d{2})$/.exec(value)?.[1]??"").padEnd(6,"0");
 return Date.parse(left)===Date.parse(right)&&fraction(left)===fraction(right);
}

type AddressPrompt={scope:string};

export function Checkout(){
 const storeRequest=useStoreSession(),searchParams=useSearchParams(),buyAgainRequested=searchParams.get("source")==="buy-again";
 const {data,ui,storeAvailability,patch,setUI,refreshCheckoutProducts,recordCartSaleConflict,refreshResource,cartHydrated,accountSessionKey,retryCartProduct,acknowledgeCartProduct,updateCart}=useNFV(),router=useRouter(),copy=COPY[ui.locale],auth=useAuth();
 const authenticated=auth.status==="authenticated",authReady=auth.status==="guest"||authenticated;
 const currentHref=typeof window!=="undefined"?window.location.pathname+window.location.search:`/store/checkout/${ui.locale}?${searchParams}`;
 const pageSession=auth.status==="guest"?capturePageSession():null;
 const memberRequired=checkoutRequiresMember(auth.status,currentHref,!!pageSession&&pageSession.binding!==GUEST_SESSION_BINDING);
 const authPending=auth.status==="checking"||auth.status==="error";
 const currentCheckout=useRef<{auth:typeof auth;owner:string;resumeProblem:boolean;addressEditingSafe:boolean;addressCorrectionAvailable:boolean;addressPrerequisite:boolean;addressScope:string;addressPrompt:AddressPrompt|null;editableDraftKey:string}|null>(null);

 const owner=authPending?auth.lastConfirmedSubject??"guest":authenticated?auth.session?.subject??"":"guest";
 const [areas,setAreas]=useState<SupportedShippingProvince[]>([]),[guest,setGuest]=useState<Guest>(EMPTY),[quota,setQuota]=useState<{active:boolean;products:{productId:string;availableUnits:number}[]}>({active:false,products:[]});
 const [shipping,setShipping]=useState<number|null>(null),[supported,setSupported]=useState(false),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(false),[shippingError,setShippingError]=useState(false),[error,setError]=useState(""),[requote,setRequote]=useState<string|null>(null),[busy,setBusy]=useState(false);
 const [discountDraft,setDiscountDraft]=useState({owner,code:""});
 const discountCode=discountDraft.owner===owner?discountDraft.code:"";
 const [quoteLoad,setQuoteLoad]=useState({key:"",session:auth.session});
 const [shippingKey,setShippingKey]=useState(""),[requoteState,setRequoteState]=useState<"idle"|"loading"|"ready"|"error">("idle");
 const previousOwner=useRef(owner),lifecycle=useRef(0),requoteRequest=useRef(0);
 const [loadVersion,setLoadVersion]=useState(0),[shippingVersion,setShippingVersion]=useState(0);
 const [resumeVersion,setResumeVersion]=useState(0),[resumeProblem,setResumeProblem]=useState(false);
 const checkoutCompleted=useRef(false),submitting=useRef(false),intent=useRef<StoreCheckoutIntent|null>(null),guestLoaded=useRef(false),address=authenticated?data.shippingAddress:null,addressState=ui.accountFetchState.address,provinceCode=authenticated?address?.provinceCode:guest.provinceCode,wardCode=authenticated?address?.wardCode:guest.wardCode;
 const loadKey=`${owner}:${ui.locale}:${loadVersion}`,expectedShippingKey=`${owner}:${provinceCode??""}:${wardCode??""}:${shippingVersion}`,quotePending=loading||quoteLoad.key!==loadKey||quoteLoad.session!==auth.session,shippingResolved=shippingKey===expectedShippingKey,shippingKnown=shippingResolved&&shipping!==null;

 const [guestSubmitted,setGuestSubmitted]=useState(false);
 const [addressDialog,setAddressDialog]=useState<AddressPrompt|null>(null),addressTrigger=useRef<HTMLElement|null>(null);
 const retireAddressDialog=useCallback((prompt?:AddressPrompt)=>{
  const boundary=currentCheckout.current;
  if(boundary&&(!prompt||boundary.addressPrompt===prompt))boundary.addressPrompt=null;
  setAddressDialog(current=>!prompt||current===prompt?null:current);
 },[]);
 const [intentOwner,setIntentOwner]=useState(""),[recovering,setRecovering]=useState(false),[intentError,setIntentError]=useState(false),[intentVersion,setIntentVersion]=useState(0);
 const [pendingOwner,setPendingOwner]=useState<string|null>(null);
 useLayoutEffect(()=>{patch({checkoutLocked:busy||recovering||intentError});return()=>patch({checkoutLocked:false})},[busy,recovering,intentError,patch]);
 const [recoveryDate,setRecoveryDate]=useState<string|null>(null);
 const [recoveryTotal,setRecoveryTotal]=useState<number|null>(null),[reauthOwner,setReauthOwner]=useState<string|null>(null);
 const [buyAgainMode,setBuyAgainMode]=useState(false),[sourceInitialized,setSourceInitialized]=useState(false);
 const [buyAgainSession,setBuyAgainSession]=useState<BuyAgainSession|null>(null),[buyAgainRows,setBuyAgainRows]=useState<BuyAgainLine[]>([]),[sourceKey,setSourceKey]=useState(""),[sourceError,setSourceError]=useState(""),[sourceVersion,setSourceVersion]=useState(0);
 const [sourceMissing,setSourceMissing]=useState(false);
 const [buyAgainCSA,setBuyAgainCSA]=useState<Record<string,boolean>>({});
 const buyAgainScope=useRef("");
 const sourceRequest=useRef(0);
 const sourceCurrent=buyAgainSession?.owner===owner&&sourceKey===`${owner}:${ui.locale}:${sourceVersion}`;
 const sourceRows=sourceCurrent?buyAgainRows:[];
 const quantities=buyAgainMode?Object.fromEntries(sourceRows.map(line=>[line.productId,line.quantity])):
  Object.fromEntries(Object.entries(ui.cart).map(([id,line])=>[id,line.quantity]));
 const useQuota=buyAgainMode?buyAgainCSA:ui.applyCSA;
 const heldQuota=useRef<{owner:string;selection:typeof ui.applyCSA}|null>(null);
 useLayoutEffect(()=>{
  // NFV clears account data on an error. Keep this checkout's draft until the owner is known.
  if(auth.status==="error"&&owner!=="guest"&&!heldQuota.current)heldQuota.current={owner,selection:ui.applyCSA};
  if(authPending)return;
  const draft=heldQuota.current;
  heldQuota.current=null;
  if(authenticated&&draft?.owner===owner&&draft.selection!==ui.applyCSA)patch({applyCSA:draft.selection});
 },[auth.status,authPending,authenticated,owner,ui.applyCSA,patch]);
 const products=buyAgainMode?sourceRows.flatMap(line=>line.product?[line.product]:[]):Object.entries(ui.cart).flatMap(([id,line])=>{
  const product=data.storeProducts[id];
  return product&&ui.cartProductState[id]!=="sale_mode_changed"&&(product.sale_mode??"unit")===line.saleMode?[product]:[];
 });
 const rememberSignIn=useCallback((attempt:StoreCheckoutIntent|null)=>{
  if(!attempt||attempt.owner==="guest")return;
  try{requireCheckoutSignIn(window.sessionStorage,attempt.owner);setReauthOwner(attempt.owner)}catch{setIntentError(true)}
 },[]);


 useEffect(()=>{
  queueMicrotask(()=>{
   try{
    const saved=window.sessionStorage.getItem(GUEST_DRAFT);
    if(saved){
     const {phoneInput,...draft}=JSON.parse(saved);
     const phone=typeof draft.phone==="string"?draft.phone:"";
     // Apply legacy normalization only when restoring an older draft.
     setGuest({...EMPTY,...draft,
      phone:phoneInput==="local"?phone:formatVietnamPhone(normalizeVietnamPhone(phone)||phone),
      phoneEntry:draft.phoneEntry==="composing"?"rejected":draft.phoneEntry
     });
    }
   }catch{}finally{guestLoaded.current=true}
  });
 },[]);
 useEffect(()=>{if(!guestLoaded.current)return;try{window.sessionStorage.setItem(GUEST_DRAFT,JSON.stringify({...guest,phoneInput:"local"}))}catch{}},[guest]);
 useEffect(()=>{if(authPending)return;const session=auth.session;let live=true;queueMicrotask(()=>{if(live){setLoading(true);setLoadError(false)}});Promise.all([getSupportedShippingAreas(ui.locale),authenticated?storeRequest(()=>getStoreQuota(ui.locale),()=>rememberSignIn(intent.current)):Promise.resolve({active:false,products:[]})]).then(([nextAreas,nextQuota])=>{if(live){setAreas(nextAreas);setQuota(nextQuota)}}).catch(()=>{if(live)setLoadError(true)}).finally(()=>{if(live){setQuoteLoad({key:loadKey,session});setLoading(false)}});return()=>{live=false}},[authPending,authenticated,auth.session,ui.locale,loadKey,storeRequest,rememberSignIn]);
 useEffect(()=>{if(authPending)return;let live=true;if(!provinceCode||!wardCode){queueMicrotask(()=>{if(live){setSupported(false);setShipping(null);setShippingError(false)}});return()=>{live=false}}queueMicrotask(()=>{if(live){setShipping(null);setShippingError(false)}});getShippingQuote(provinceCode,wardCode).then(result=>{if(live){setSupported(result.supported);setShipping(result.shippingFeeVnd);setShippingKey(expectedShippingKey)}}).catch(()=>{if(live){setSupported(false);setShipping(null);setShippingError(true)}});return()=>{live=false}},[authPending,provinceCode,wardCode,shippingVersion,expectedShippingKey]);

 // Session/locale changes invalidate pending work but never reopen a completed checkout.
 useLayoutEffect(()=>()=>{lifecycle.current+=1},[owner,auth.status,auth.session,ui.locale,buyAgainMode]);
 useEffect(()=>{if(!authPending&&previousOwner.current!==owner){previousOwner.current=owner;if(!buyAgainMode)patch({applyCSA:{}})}submitting.current=checkoutCompleted.current;setBusy(checkoutCompleted.current);setRequote(null);setRequoteState("idle");setError("");setRecovering(!!intent.current);setRecoveryDate(intent.current?.payload.delivery_date??null);setRecoveryTotal(intent.current?.payload.expected_total_vnd??null)},[owner,authPending,auth.status,auth.session,ui.locale,patch,buyAgainMode]);
 // Replaying the exact saved request also works when prices, address or cart changed after reload.
 // eslint-disable-next-line react-hooks/set-state-in-effect
 useEffect(()=>{if(authPending)return;intent.current=null;setRecovering(false);setRecoveryDate(null);setRecoveryTotal(null);setIntentError(false);setPendingOwner(null);setReauthOwner(null);try{const pending=pendingCheckoutOwner(window.sessionStorage,owner);setPendingOwner(pending);setReauthOwner(checkoutSignInOwner(window.sessionStorage));intent.current=pending!==null&&pending!==owner?null:readCheckoutIntent(window.sessionStorage,owner);setRecovering(!!intent.current);setRecoveryDate(intent.current?.payload.delivery_date??null);setRecoveryTotal(intent.current?.payload.expected_total_vnd??null)}catch{setIntentError(true)}setIntentOwner(owner)},[authPending,owner,intentVersion]);
 useEffect(()=>{
  if(authPending)return;
  let live=true;
  const load=async()=>{
   if(live)setSourceInitialized(true);
   try{
    const saved=readCheckoutIntent(window.sessionStorage,owner);
    const mode=saved?!!saved.buyAgain:buyAgainRequested;
    if(!live)return;
    setBuyAgainMode(mode);setSourceMissing(false);setSourceError("");
    const stored=mode?readBuyAgain(window.sessionStorage,owner):null;
    let session=mode?(saved?.buyAgain?(stored?.orderId===saved.buyAgain.orderId&&stored.sessionId===saved.buyAgain.sessionId?stored:{owner,...saved.buyAgain}):stored):null;
    if(session&&!stored)saveBuyAgain(window.sessionStorage,session);
    if(mode&&authenticated&&!saved){
     const href=window.location.pathname+window.location.search;
     const resumed=checkoutContinuationForRoute(window.sessionStorage,owner,href);
     if(checkoutHasResume(href)){
      if(!resumed){setSourceMissing(true);return;}
      const existing=session;
      session=continuationBuyAgain(resumed,existing);
      if(!session){setSourceMissing(true);return;}
      if(!existing)saveBuyAgain(window.sessionStorage,session);
     }
    }
    const scope=JSON.stringify([owner,ui.locale,sourceVersion,intentVersion,session?.sessionId]);
    if(scope!==buyAgainScope.current){buyAgainScope.current=scope;setBuyAgainCSA({});}
    if(!mode)return;
    setBuyAgainSession(session);setBuyAgainRows([]);setSourceKey("");
    if(!authenticated||!session){setSourceMissing(true);return;}
    const sequence=++sourceRequest.current;
    const rows=await storeRequest(()=>prepareBuyAgain(session.orderId,ui.locale));
    if(!live||sequence!==sourceRequest.current)return;
    const reviewed=updateBuyAgain(window.sessionStorage,session,current=>reviewBuyAgainProducts(current,rows));
    if(!reviewed){setSourceMissing(true);return;}
    setBuyAgainSession(reviewed);
    setBuyAgainRows(rows);setSourceError(buyAgainMessage(rows,ui.locale,reviewed.products));setSourceKey(`${owner}:${ui.locale}:${sourceVersion}`);
   }catch{if(live)setSourceError(ui.locale==="vi"?"Chưa thể kiểm tra sản phẩm. Vui lòng thử lại.":"Products could not be checked. Please try again.")}
  };
  void load();return()=>{live=false};
 },[authPending,auth.session,owner,authenticated,ui.locale,sourceVersion,storeRequest,buyAgainRequested,intentVersion,resumeVersion]);
 const quote=useMemo(()=>buildStoreQuote({products,quantities,useQuota,quota:quota.products,hasActiveCsa:authenticated&&quota.active&&!quotePending}),[products,quota,useQuota,quantities,authenticated,quotePending]);
 const guestReview=reviewGuestBuyer(guest,areas),guestValid=guestReview.complete;
 const tooManyProducts=Object.keys(quantities).length>STORE_MAX_ORDER_LINES;
 const pendingWeightEdit=!buyAgainMode&&hasPendingCartWeightEdit(ui.cart,ui.cartWeightDrafts??{});
 const cartReady=!pendingWeightEdit&&!tooManyProducts&&(buyAgainMode
  ?sourceInitialized&&sourceCurrent&&!sourceError&&buyAgainRows.length>0&&buyAgainRows.every(line=>line.reason===null&&line.product?.sale_configuration_fingerprint&&!buyAgainSession?.products?.[line.productId]?.saleConfigurationReview&&buyAgainSession?.products?.[line.productId]?.saleConfigurationFingerprint===line.product.sale_configuration_fingerprint&&isStorePurchaseQuantity(line.quantity,storePurchaseBounds(line.product)))
  :cartHydrated&&products.length===Object.keys(ui.cart).length&&products.every(product=>{
   const id=product.id,verified=storeAvailability[id];
   return ui.cartProductState[id]==="ready"&&!ui.cartProductNotice[id]&&!!product.sale_configuration_fingerprint&&
    ui.cart[id].saleConfigurationFingerprint===product.sale_configuration_fingerprint&&isStorePurchaseQuantity(ui.cart[id].quantity,storePurchaseBounds(product,verified));
  }));
 const quoteFinal=accountSessionKey===owner&&(!authenticated||addressState==="ready")&&!quotePending&&!loadError&&!shippingError&&supported&&shippingKnown&&cartReady&&requoteState!=="loading"&&requoteState!=="error";
 const missingContact=address?(!address.phone.trim()?"phone":!address.name.trim()?"name":null):authenticated?(!data.profile.phone.trim()?"phone":!data.profile.name.trim()?"name":null):null;
 const addressBlocked=authenticated&&addressState==="ready"&&!missingContact&&(!address||!address.provinceCode||!address.wardCode||!address.detail.trim()||address.isSupported===false||shippingResolved&&!shippingError&&!supported);
 const addressEditingSafe=authenticated&&addressState==="ready"&&(!address||!!address.shippingAddressVersion)&&accountSessionKey===owner&&intentOwner===owner&&!intentError&&!recovering&&pendingOwner===null&&(!reauthOwner||reauthOwner===owner)&&!busy&&!resumeProblem&&sourceInitialized&&cartHydrated&&(buyAgainMode?sourceCurrent:Object.keys(ui.cart).length>0);
 const addressCorrectionAvailable=addressBlocked&&addressEditingSafe;
 const addressPrerequisite=addressCorrectionAvailable&&cartReady&&!quotePending&&!loadError;
 const addressScope=JSON.stringify([owner,auth.session?.binding,ui.locale,currentHref,buyAgainMode,buyAgainSession?.sessionId,buyAgainSession?.orderId,resumeVersion]);
 const addressPrompt=addressCorrectionAvailable&&addressDialog?.scope===addressScope?addressDialog:null;
 if(addressDialog&&!addressPrompt)setAddressDialog(null);
 const addressActionBoundary=()=>{
  const boundary=currentCheckout.current;
  if(!boundary?.addressEditingSafe||boundary.auth.status!=="authenticated"||boundary.auth.session?.subject!==owner||boundary.owner!==owner||boundary.addressScope!==addressScope)return null;
  if(window.location.pathname+window.location.search!==currentHref||submitting.current||intent.current||checkoutCompleted.current)return null;
  const binding=boundary.auth.session.binding,page=capturePageSession();
  return binding&&(binding!==page?.binding||!isPageSessionCurrent(page))?null:boundary;
 };
 const addressStorage=()=>{
  try{
   const storage=window.sessionStorage;
   if(pendingCheckoutOwner(storage,owner)===null)return storage;
   setIntentVersion(value=>value+1);
  }catch{setIntentError(true);}
  retireAddressDialog();
  return null;
 };
 const requestAddress=(purchase=false)=>{
  const boundary=addressActionBoundary();
  if(!boundary||boundary.addressPrompt||!(purchase?boundary.addressPrerequisite:boundary.addressCorrectionAvailable)||!addressStorage())return;
  addressTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
  setAddressDialog({scope:addressScope});
 };
 const ready=quoteFinal&&accountSessionKey===owner&&(authenticated?!!address?.updatedAt&&!!address.shippingAddressVersion&&!addressBlocked&&!missingContact:guestValid);
 const voucherCopy=VOUCHER_COPY[ui.locale];

 const quoteSessionScope=auth.session?.binding??owner;
 const couponScopeKey=JSON.stringify({owner,quoteSessionScope,locale:ui.locale,products,quantities,useQuota,address,quota,sourceKey,source:buyAgainSession});
 const [applied,setAppliedCoupon]=useState<{code:string;scope:string}|null>(null),[voucherVersion,setVoucherVersion]=useState(0);
 const appliedCoupon=authenticated&&applied?.scope===couponScopeKey?applied.code:"";
 const applyingCoupon=useRef<{started:boolean}|null>(null);

 const [voucherError,setVoucherError]=useState<string|null>(null);
 const voucherScopeReady=authenticated&&accountSessionKey===owner&&!quotePending&&addressState==="ready"&&(!buyAgainMode||sourceCurrent);
 if(!authPending&&discountDraft.owner!==owner){
  setDiscountDraft({owner,code:""});setAppliedCoupon(null);setVoucherError(null);
 }else if(applied&&voucherScopeReady&&applied.scope!==couponScopeKey){
  setAppliedCoupon(null);
 }
 useLayoutEffect(()=>{if(authPending)applyingCoupon.current=null},[authPending]);
 const guestAddress=guestReview.value?{recipient_name:guestReview.value.name,phone_number:guestReview.value.phone,province_code:guestReview.value.provinceCode,ward_code:guestReview.value.wardCode,address:guestReview.value.address}:undefined;
 const saleReviewPending=isSaleConfigurationChange(requote);
 const recordSaleConfigurationConflict=(failure:unknown,lines:ReadonlyArray<{product_id:string}>,snapshot=ui.cart,session=buyAgainSession)=>{
  if(!(failure instanceof AccountApiError))return null;
  const conflict=saleConfigurationConflict(failure,lines);
  if(!conflict)return null;
  if(buyAgainMode&&session){
   try{
    const next=updateBuyAgain(window.sessionStorage,session,current=>{
     const products=current.products??{};
     return {...current,products:recordSaleConflict(products,conflict,products)};
    });
    if(next)setBuyAgainSession(next);else setSourceMissing(true);
   }catch{setIntentError(true);throw Error("buy_again_storage_failed");}
  }else recordCartSaleConflict(conflict,snapshot);
  return conflict;
 };
 const delivery=useCheckoutDelivery({buyer:owner,session:auth.session,sessionScope:quoteSessionScope,locale:ui.locale,enabled:authReady&&(!memberRequired||pendingOwner==="guest")&&!resumeProblem&&intentOwner===owner&&accountSessionKey===owner&&!recovering&&!intentError&&(pendingOwner===null||pendingOwner===owner),ready:ready&&!saleReviewPending,locked:busy||recovering||pendingOwner!==null,request:{locale:ui.locale,lines:quote.lines.map(line=>({product_id:line.product.id,sale_mode:line.product.sale_mode??"unit",quantity:line.quantity,use_quota:line.useQuota,
    expected_sale_configuration_fingerprint:buyAgainMode?buyAgainSession?.products?.[line.product.id]?.saleConfigurationFingerprint:ui.cart[line.product.id]?.saleConfigurationFingerprint})),...(authenticated?{}:{guest:guestAddress}),...(authenticated&&appliedCoupon?{coupon_code:appliedCoupon}:{})},context:JSON.stringify({address,quota,products,source:buyAgainSession,sourceKey,voucherVersion}),onQuoteConflict:(failure,request)=>{
     const conflict=recordSaleConfigurationConflict(failure,request.lines);
     if(!conflict)return;
     handledQuoteError.current=failure;setAppliedCoupon(null);setRequote(conflict.kind);setError(requoteMessage(conflict.kind));void refreshRequote(conflict.kind);
    },run:storeRequest});
 const requestDeliveryQuote=delivery.requestQuote;
 const quoteErrorCode=delivery.error instanceof AccountApiError?delivery.error.code:null;
 const basketQuoteError=quoteErrorCode==="commerce_weight_disabled"?STORE_COPY[ui.locale].weightDisabled:
  quoteErrorCode==="store_order_amount_out_of_range"?STORE_COPY[ui.locale].amountOutOfRange:null;
 const continuation=useRef<CheckoutContinuation|null>(null),continuationOwner=useRef("");
 const [continuationReady,setContinuationReady]=useState("");
 const [resumePreview,setResumePreview]=useState(false);
 const checkoutHref=`/store/checkout/${ui.locale}${buyAgainMode||buyAgainRequested?"?source=buy-again":""}`;
 useEffect(()=>{
  const returned=(event:PageTransitionEvent)=>{if(!event.persisted)return;retireAddressDialog();continuationOwner.current="";setContinuationReady("");setResumeVersion(value=>value+1);if(!buyAgainMode)for(const id of Object.keys(ui.cart))retryCartProduct(id);};
  window.addEventListener("pageshow",returned);return()=>window.removeEventListener("pageshow",returned);
 },[buyAgainMode,ui.cart,retryCartProduct,retireAddressDialog]);
 useEffect(()=>{
  const retire=()=>retireAddressDialog();
  window.addEventListener("pagehide",retire);window.addEventListener("popstate",retire);
  return()=>{window.removeEventListener("pagehide",retire);window.removeEventListener("popstate",retire);};
 },[retireAddressDialog]);
 useEffect(()=>{
  if(!authenticated||authPending||intentOwner!==owner||!recovering&&pendingOwner!==owner)return;
  try{
   const saved=checkoutContinuationForRoute(window.sessionStorage,owner,currentHref);
   if(saved)clearCheckoutContinuation(window.sessionStorage,saved);
   if(checkoutHasResume(currentHref))clearCheckoutResume(window);
  }catch{/* Editable storage must never replace or block submitted-request recovery. */}
  continuation.current=null;
  let active=true;queueMicrotask(()=>{if(active)setContinuationReady("");});
  return()=>{active=false;};
 },[authenticated,authPending,intentOwner,owner,recovering,pendingOwner,currentHref]);
 useEffect(()=>{
  if(!authenticated||authPending||accountSessionKey!==owner||intentOwner!==owner||!sourceInitialized||buyAgainRequested&&!buyAgainMode||intentError||recovering||pendingOwner!==null||!checkoutHasResume(currentHref))return;
  const key=JSON.stringify([owner,currentHref,resumeVersion]);
  if(continuationOwner.current===key)return;
  let active=true;
  queueMicrotask(()=>{if(!active)return;
  try{
   const saved=checkoutContinuationForRoute(window.sessionStorage,owner,currentHref);
   if(saved?.draft.kind==="store"&&buyAgainMode&&!sourceCurrent&&!sourceMissing&&!sourceError)return;
   continuationOwner.current=key;continuation.current=null;
   if(!saved||saved.draft.kind!=="store"||saved.draft.mode!==(buyAgainMode?"buy-again":"cart")||buyAgainMode&&saved.draft.buyAgainSessionId!==buyAgainSession?.sessionId){setContinuationReady("");setResumeProblem(true);setError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);clearCheckoutResume(window);return;}
   continuation.current=saved;
   setContinuationReady(saved.id);
   if(buyAgainMode)setBuyAgainCSA(saved.draft.quota);else patch({applyCSA:saved.draft.quota});
   setDiscountDraft({owner,code:saved.draft.voucher});setAppliedCoupon(null);
   delivery.select(saved.draft.deliveryDate);setResumePreview(true);
  }catch{setResumeProblem(true);setError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
  });return()=>{active=false};
 // Restore once per verified owner/source. Existing cart, quota and calendar checks validate selections.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[authenticated,authPending,accountSessionKey,owner,intentOwner,sourceInitialized,buyAgainMode,buyAgainRequested,sourceCurrent,sourceMissing,sourceError,buyAgainSession?.sessionId,intentError,recovering,pendingOwner,currentHref,resumeVersion,ui.locale,patch]);
 const editableDraft:StoreContinuationDraft={kind:"store",mode:buyAgainMode?"buy-again":"cart",buyAgainSessionId:buyAgainMode?buyAgainSession?.sessionId??null:null,...(buyAgainMode&&buyAgainSession?{buyAgainOrderId:buyAgainSession.orderId}:{}),deliveryDate:delivery.date,quota:useQuota,voucher:discountCode};
 const editableDraftKey=JSON.stringify(editableDraft);
 useLayoutEffect(()=>{
  currentCheckout.current={auth,owner:accountSessionKey,resumeProblem,addressEditingSafe,addressCorrectionAvailable,addressPrerequisite,addressScope,addressPrompt,editableDraftKey};
  return()=>{currentCheckout.current=null;};
 },[auth,accountSessionKey,resumeProblem,addressEditingSafe,addressCorrectionAvailable,addressPrerequisite,addressScope,addressPrompt,editableDraftKey]);
 useEffect(()=>{
  const saved=continuation.current;
  if(!authenticated||authPending||!saved||saved.id!==continuationReady||saved.owner!==owner||accountSessionKey!==owner||intentOwner!==owner||intentError||recovering||pendingOwner!==null)return;
  let active=true;
  queueMicrotask(()=>{if(active)try{if(!updateCheckoutContinuation(window.sessionStorage,saved,JSON.parse(editableDraftKey) as StoreContinuationDraft,checkoutHref)){continuation.current=null;setContinuationReady("");setResumeProblem(true);setError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);clearCheckoutResume(window);}}catch{setError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}});
  return()=>{active=false};
 },[authenticated,authPending,owner,accountSessionKey,intentOwner,intentError,recovering,pendingOwner,editableDraftKey,continuationReady,ui.locale,checkoutHref]);
 const validateEditableContinuation=()=>{
  const href=window.location.pathname+window.location.search;
  if(!checkoutHasResume(href))return true;
  try{
   const boundary=currentCheckout.current;
   if(boundary?.auth.status==="authenticated"&&boundary.auth.session?.subject===owner&&boundary.owner===owner&&continuation.current&&checkoutContinuationForRoute(window.sessionStorage,owner,href)?.id===continuation.current.id)return true;
   continuation.current=null;setContinuationReady("");setResumeProblem(true);setError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);clearCheckoutResume(window);
  }catch{setResumeProblem(true);setError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
  return false;
 };
 const openAccount=(core=false,prompt?:AddressPrompt)=>{
  const boundary=addressActionBoundary();
  if(!boundary||prompt&&(boundary.addressPrompt!==prompt||!boundary.addressCorrectionAvailable))return;
  const storage=addressStorage();
  if(!storage||!validateEditableContinuation())return;
  try{
   const saved=saveCheckoutContinuation(storage,{owner,returnTo:checkoutHref,draft:JSON.parse(boundary.editableDraftKey) as StoreContinuationDraft},crypto.randomUUID());
   continuation.current=saved;
   setContinuationReady(saved.id);
   continuationOwner.current=JSON.stringify([owner,checkoutResumeHref(saved),resumeVersion]);
   window.history.replaceState(window.history.state,"",checkoutResumeHref(saved));
   if(prompt)retireAddressDialog(prompt);
   window.location.assign(core?siteAccountHref(ui.locale,checkoutResumeHref(saved)):checkoutAddressHref(saved));
  }catch{if(prompt)retireAddressDialog(prompt);setError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);}
 };
 const requestVerifiedQuote=useCallback(async()=>{
  const request=lifecycle.current;
  const fresh=await requestDeliveryQuote();
  if(request!==lifecycle.current)return null;
  if(!fresh||!authenticated||matchesShippingAddress(fresh,address))return fresh;
  const sequence=++requoteRequest.current;
  setAppliedCoupon(null);setRequote("shipping_address_changed");setRequoteState("loading");setError(copy.addressRequote);
  try{
   await refreshResource("address");
   if(request===lifecycle.current&&sequence===requoteRequest.current)setRequoteState("ready");
  }catch{
   if(request===lifecycle.current&&sequence===requoteRequest.current)setRequoteState("error");
  }
  return null;
 },[requestDeliveryQuote,authenticated,address,copy.addressRequote,refreshResource]);
 // This effect consumes only an explicit Apply action, never ordinary date/quota edits.
 useEffect(()=>{
  const attempt=applyingCoupon.current;
  if(!attempt||attempt.started||!appliedCoupon||!authReady)return;
  attempt.started=true;
  void requestVerifiedQuote().catch(()=>{}).finally(()=>{if(applyingCoupon.current===attempt)applyingCoupon.current=null});
 },[voucherVersion,appliedCoupon,requestVerifiedQuote,authReady]);
 const serverQuote=delivery.quote&&(!authenticated||matchesShippingAddress(delivery.quote,address))?delivery.quote:null;
 const voucherWanted=authenticated&&!!discountCode.trim();
 const voucherLoading=!!appliedCoupon&&delivery.quoteLoading;
 const previousQuote=delivery.previousQuote&&(!authenticated||matchesShippingAddress(delivery.previousQuote,address))?delivery.previousQuote:null;
 const itemQuote=serverQuote??previousQuote;
 const voucherSummary=itemQuote?.coupon?itemQuote:undefined;
 const voucherReady=!voucherWanted||!!voucherSummary&&voucherSummary.coupon?.code===discountCode.trim().toUpperCase();
 const displayQuote=itemQuote?(()=>{
  const lines=quote.lines.map(line=>{
   const expected=itemQuote.lines.find(item=>item.product_id===line.product.id.toLowerCase())!;
   return {...line,product:{...line.product,retail_price_vnd:expected.expected_unit_price_vnd,available_quantity:expected.expected_available_quantity},quantity:expected.quantity,useQuota:expected.use_quota,quotaQuantity:expected.expected_quota_quantity,quotaUnits:expected.expected_quota_quantity*csaHundredths(line.product.csa_quota_group?.cost??0)/100,cashQuantity:expected.quantity-expected.expected_quota_quantity,cashSubtotalVnd:expected.cash_subtotal_vnd};
  });
  const quotaValueVnd=lines.reduce((sum,line)=>sum+line.quotaQuantity*line.product.retail_price_vnd,0);
  return {...quote,lines,goodsValueVnd:BigInt(itemQuote.subtotalVnd)+BigInt(quotaValueVnd),quotaValueVnd,cashSubtotalVnd:itemQuote.subtotalVnd};
 })():quote;
 const selectedDay=delivery.calendar?.dates.find(day=>day.date===delivery.date);
 const localShipping=selectedDay&&shippingKnown&&!delivery.invalidDate?(selectedDay.freeShipping?0:shipping):null;
 const displayShipping=serverQuote?.shippingFeeVnd??localShipping;
 const displayDiscount=voucherSummary?.discountAmountVnd??0;
 // Hide estimates outside the wire range while leaving Core's read-only quote available.
 const subtotalOutOfRange=!Number.isSafeInteger(displayQuote.cashSubtotalVnd);
 const estimatedTotal=subtotalOutOfRange||displayShipping===null?null:displayQuote.cashSubtotalVnd-displayDiscount+displayShipping;
 const displayTotal=ready&&voucherReady?serverQuote?.totalVnd??(Number.isSafeInteger(estimatedTotal)?estimatedTotal:null):null;
 const amountOutOfRange=subtotalOutOfRange||estimatedTotal!==null&&!Number.isSafeInteger(estimatedTotal);
 const freeCompanion=serverQuote?serverQuote.shippingDiscountReason==="csa_companion_delivery":!!selectedDay?.freeShipping;
 const applyVoucher=()=>{
  if(!authenticated||!ready||saleReviewPending||!selectedDay||delivery.invalidDate||delivery.calendarError||busy||intent.current||checkoutCompleted.current||applyingCoupon.current)return;
  if(!/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(discountCode.trim().toUpperCase())){setVoucherError(voucherCopy.invalid);return;}
  applyingCoupon.current={started:false};setVoucherError(null);setAppliedCoupon({code:discountCode.trim().toUpperCase(),scope:couponScopeKey});setVoucherVersion(value=>value+1);
 };
 const removeVoucher=()=>{if(busy||intent.current||checkoutCompleted.current)return;applyingCoupon.current=null;setDiscountDraft({owner,code:""});setAppliedCoupon(null);setVoucherError(null);setVoucherVersion(value=>value+1)};
 useEffect(()=>{
  if(!resumePreview||!authenticated||!ready||saleReviewPending||!selectedDay||delivery.invalidDate||delivery.calendarError||busy||recovering||intentError||pendingOwner!==null)return;
  let active=true;
  queueMicrotask(()=>{if(!active)return;
  // Preview only; restoring a draft never calls submit or creates an order.
  setResumePreview(false);
  if(voucherWanted)applyVoucher();else void requestVerifiedQuote().catch(()=>{});
  });return()=>{active=false};
 // Consume one restored draft, using the current preview/application mechanisms.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[resumePreview,authenticated,ready,saleReviewPending,selectedDay,delivery.invalidDate,delivery.calendarError,busy,recovering,intentError,pendingOwner,voucherWanted,requestVerifiedQuote]);
 const refreshRequote=async(reason=requote)=>{
  const request=lifecycle.current,sequence=++requoteRequest.current;setRequoteState("loading");setShippingVersion(value=>value+1);
  const sourceSequence=++sourceRequest.current;
  const current=()=>request===lifecycle.current&&sequence===requoteRequest.current;
  try{
   const refreshAreas=reason==="shipping_area_unsupported"||reason==="shipping_address_changed";
   const [nextQuota,refreshed,nextAreas]=await Promise.all([
    authenticated?storeRequest(()=>getStoreQuota(ui.locale),()=>rememberSignIn(intent.current)):Promise.resolve({active:false,products:[]}),
    buyAgainMode?storeRequest(async()=>{if(!buyAgainSession)throw Error("missing_buy_again");return prepareBuyAgain(buyAgainSession.orderId,ui.locale)}):
     refreshCheckoutProducts(Object.keys(ui.cart),current).then(()=>null),
    refreshAreas?getSupportedShippingAreas(ui.locale):Promise.resolve(null),
    authenticated&&refreshAreas?refreshResource("address"):Promise.resolve(),
   ]);
   if(!current())return;
   setQuota(nextQuota);if(nextAreas)setAreas(nextAreas);
   if(refreshed){
    if(sourceSequence!==sourceRequest.current)return;
    if(!buyAgainSession)throw Error("missing_buy_again");
    const reviewed=updateBuyAgain(window.sessionStorage,buyAgainSession,session=>reviewBuyAgainProducts(session,refreshed));
    if(!reviewed){setSourceMissing(true);return;}
    setBuyAgainSession(reviewed);
    setBuyAgainRows(refreshed);setSourceError(buyAgainMessage(refreshed,ui.locale,reviewed.products));setSourceKey(`${owner}:${ui.locale}:${sourceVersion}`);
   }
   if(refreshAreas&&!authenticated)setGuestSubmitted(true);
   setRequoteState("ready");
  }catch{if(current())setRequoteState("error")}
 };
 const requoteMessage=(reason:unknown)=>reason==="sale_mode_changed"?STORE_COPY[ui.locale].saleModeChanged:
  reason==="sale_configuration_changed"?SALE_CHANGE_COPY[ui.locale].configuration:reason==="delivery_date_invalid"?DELIVERY_COPY[ui.locale].invalid:reason==="price_changed"?copy.priceRequote:reason==="stock_changed"?copy.stockRequote:reason==="quota_changed"?copy.quotaRequote:reason==="shipping_address_changed"?copy.addressRequote:reason==="total_changed"?copy.totalRequote:copy.changed;
 const handledQuoteError=useRef<unknown>(null);
 useEffect(()=>{
  let active=true;
  if(!delivery.error||delivery.error===handledQuoteError.current)return;
  queueMicrotask(()=>{if(!active)return;
  handledQuoteError.current=delivery.error;
  const failure=delivery.error;
  if(failure instanceof AccountApiError){
   const reason=checkoutRequoteReason(failure);
   if(reason&&reason!=="voucher_changed"&&reason!=="delivery_date_invalid"){
    setAppliedCoupon(null);
    setRequote(reason);setError(requoteMessage(reason));void refreshRequote(reason);
   }
  }
  });
  return()=>{active=false};
 // Recovery owns the current failed quote; resource refresh does not re-handle it.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[delivery.error]);
 const submit=async()=>{
  const boundary=currentCheckout.current;if(!boundary||boundary.resumeProblem&&!intent.current)return;
  const currentAuth=boundary.auth,currentOwner=currentAuth.status==="authenticated"?currentAuth.session?.subject:currentAuth.status==="guest"?"guest":null;
  const binding=currentAuth.status==="guest"?capturePageSession():null;
  if(currentOwner!==owner||boundary.owner!==owner||checkoutRequiresMember(currentAuth.status,window.location.pathname+window.location.search,!!binding&&binding.binding!==GUEST_SESSION_BINDING)&&intent.current?.owner!=="guest")return;
  if(memberRequired&&intent.current?.owner!=="guest"||resumeProblem&&!intent.current)return;
  if(!intent.current&&!validateEditableContinuation())return;
  if(!authReady||checkoutCompleted.current||submitting.current||intentOwner!==owner||intentError||pendingOwner!==null&&pendingOwner!==owner)return;
  if(!intent.current){
   if(!authenticated){setGuestSubmitted(true);if(!guestReview.complete)return;}
   if(!ready||!selectedDay||delivery.invalidDate||delivery.calendarError||!voucherReady||voucherLoading||requote)return;
  }
  const request=lifecycle.current;
  let attempt=intent.current;
  submitting.current=true;setBusy(true);setError("");
  try{
   if(!attempt){
    const fresh=await requestVerifiedQuote();
    if(request!==lifecycle.current||!fresh)return;
    if(displayShipping===null||displayTotal===null||!matchesCheckoutEstimate(fresh,{quote:displayQuote,deliveryDate:delivery.date,shippingFeeVnd:displayShipping,discountAmountVnd:displayDiscount,totalVnd:displayTotal,voucherCode:appliedCoupon})){
     setRequote("changed");setRequoteState("ready");setError(copy.changed);return;
    }
    const payload=checkoutPayload({quote:fresh,locale:ui.locale,guest:authenticated?undefined:guestAddress,idempotencyKey:crypto.randomUUID()});
    attempt={owner,payload,contractVersion:STORE_COMMERCE_VERSION,saleConfigurationVersion:STORE_SALE_CONFIGURATION_VERSION,...(buyAgainMode&&buyAgainSession?{buyAgain:{orderId:buyAgainSession.orderId,sessionId:buyAgainSession.sessionId}}:{})};
    try{saveCheckoutIntent(window.sessionStorage,attempt)}catch{setIntentError(true);return;}
    intent.current=attempt;setPendingOwner(owner);
    try{if(continuation.current)clearCheckoutContinuation(window.sessionStorage,continuation.current);}catch{/* The submitted intent remains authoritative. */}
    continuation.current=null;setContinuationReady("");
    // Persisting the submitted request consumes editable resume before any response or effect.
    try{if(checkoutHasResume(window.location.pathname+window.location.search))clearCheckoutResume(window);}catch{/* Official recovery still owns the persisted request. */}
   }
   const submitted=attempt;
   const order=await storeRequest(()=>createStoreCheckout(submitted.payload,submitted.contractVersion??1,submitted.saleConfigurationVersion),()=>rememberSignIn(submitted));
   if(request!==lifecycle.current)return;
   // A successful checkout is terminal until navigation unmounts this screen.
   checkoutCompleted.current=true;
   try{clearCheckoutIntent(window.sessionStorage,attempt.owner);clearCheckoutSignIn(window.sessionStorage,attempt.owner);setReauthOwner(null);setPendingOwner(null)}catch{/* A retained request will replay the same Backend order. */}
   intent.current=null;setRecovering(false);
   if(checkoutHasResume(window.location.pathname+window.location.search))clearCheckoutResume(window);
   if(attempt.buyAgain){try{clearBuyAgain(window.sessionStorage,attempt.owner,attempt.buyAgain.sessionId)}catch{}}
   else setUI(state=>({...state,...cartAfterCheckout(state,submitted.payload.lines)}));
   if(!attempt.buyAgain)try{window.sessionStorage.removeItem(GUEST_DRAFT)}catch{}
   if(attempt.buyAgain)router.replace(storeOrderHref(order));
   else router.push(storeOrderHref(order));
  }catch(reason){
   if(request!==lifecycle.current)return;
   if(isUnauthorized(reason)||!attempt)return;
   if(reason instanceof AccountApiError&&checkoutDefinitelyRejected(reason)){
    const snapshot=Object.fromEntries(Object.entries(ui.cart).filter(([id,line])=>attempt!.payload.lines.some(sent=>sent.product_id===id&&(sent.sale_mode??"unit")===line.saleMode&&sent.expected_sale_configuration_fingerprint===line.saleConfigurationFingerprint)));
    try{recordSaleConfigurationConflict(reason,attempt.payload.lines,snapshot,attempt.buyAgain?{owner:attempt.owner,...attempt.buyAgain}:null)}catch{return;}
    try{clearCheckoutIntent(window.sessionStorage,attempt.owner);clearCheckoutSignIn(window.sessionStorage,attempt.owner);setReauthOwner(null);setPendingOwner(null);intent.current=null;setRecovering(false)}catch{setIntentError(true);return;}
    const refreshReason=checkoutRequoteReason(reason);
    setVoucherVersion(value=>value+1);delivery.refresh();
    if(refreshReason==="voucher_changed"){setAppliedCoupon(null);setVoucherError(null);setRequote(refreshReason);setRequoteState("ready");setError(reason.code.startsWith("coupon_")?voucherMessage(reason,ui.locale):voucherCopy.changed)}
    else if(refreshReason){setRequote(refreshReason);setError(requoteMessage(refreshReason));await refreshRequote(refreshReason)}else setError(reason.code==="store_membership_frozen"?storeMembershipFrozenMessage(ui.locale):reason.code==="store_payment_unavailable"?copy.paymentUnavailable:reason.code==="commerce_weight_disabled"?STORE_COPY[ui.locale].weightDisabled:reason.code==="store_order_amount_out_of_range"?STORE_COPY[ui.locale].amountOutOfRange:copy.failed);
   }else{setRecoveryDate(attempt.payload.delivery_date??null);setRecoveryTotal(attempt.payload.expected_total_vnd);setRecovering(true);setError("");}
  }finally{if(request===lifecycle.current&&!checkoutCompleted.current){submitting.current=false;setBusy(false)}}
 };

 // Presentation only: the existing readiness/submit rules remain authoritative.
 const screenIdentity=`${owner}:${ui.locale}`;
 const basePending=!sourceInitialized||!cartHydrated||auth.status==="checking"||accountSessionKey!==owner||intentOwner!==owner;
 const productsPending=!buyAgainMode&&Object.keys(ui.cart).some(id=>ui.cartProductState[id]==="loading");
 const sourcePending=buyAgainMode&&!sourceCurrent&&!sourceError&&!sourceMissing;
 const shippingPending=!!provinceCode&&!!wardCode&&!shippingResolved&&!shippingError;
 const resourcesPending=quotePending||authenticated&&addressState==="loading"||delivery.calendarLoading||productsPending||sourcePending||shippingPending;
 const resourceFailed=loadError||shippingError||authenticated&&addressState==="error"||!!delivery.calendarError||!!sourceError||!buyAgainMode&&Object.keys(ui.cart).some(id=>["error","unavailable","sale_mode_changed"].includes(ui.cartProductState[id]));
 const [presentation,setPresentation]=useState({identity:screenIdentity,shown:false});
 if(presentation.identity!==screenIdentity||(!basePending&&(!resourcesPending||resourceFailed)&&!presentation.shown)){
  setPresentation({identity:screenIdentity,shown:!basePending&&(!resourcesPending||resourceFailed)});
 }
 const initialPending=resourcesPending&&!resourceFailed&&(presentation.identity!==screenIdentity||!presentation.shown);
 const updating=resourcesPending||requoteState==="loading";
 const loadingScreen=<main className="main-content"><div className="container store-commerce"><div className="checkout-initial-loading"><DataState kind="loading" title={copy.loading}/></div></div></main>;

 const intentProblem=intentError&&<div><DataState kind="error" title={ui.locale==="vi"?"Không thể khôi phục lần đặt hàng. Hãy kiểm tra đơn hàng hoặc liên hệ cửa hàng trước khi đặt lại.":"The checkout attempt could not be restored. Check your orders or contact the store before placing another order."} action={{label:copy.retry,onClick:()=>setIntentVersion(value=>value+1)}}/><a className="btn btn-outline" href={`/store/${ui.locale}`}>{COPY[ui.locale].explore}</a> <a className="btn btn-outline" href={`/account/${ui.locale}?tab=orders`}>{ui.locale==="vi"?"Kiểm tra đơn hàng":"Check orders"}</a> <a className="btn btn-plain" href="#site-contact">{ui.locale==="vi"?"Liên hệ cửa hàng":"Contact the store"}</a></div>;
 const requiredMemberOwner=pendingOwner!=="guest"?pendingOwner??reauthOwner:reauthOwner;
 if(auth.status==="error")return <main className="main-content"><div className="container"><DataState kind="error" title={ui.locale==="vi"?"Chưa thể xác minh phiên truy cập. Vui lòng thử lại.":"Could not verify your session. Please try again."} action={{label:copy.retry,onClick:()=>void auth.refresh()}}/></div></main>;
 if(auth.status!=="checking"&&auth.status!=="guest"&&intentOwner===owner&&pendingOwner==="guest")return <main className="main-content"><div className="container"><DataState kind="error" title={ui.locale==="vi"?"Lần đặt hàng khi chưa đăng nhập vẫn chưa rõ kết quả. Hãy đăng xuất, rồi mở lại giỏ hàng để kiểm tra đơn đã gửi.":"Your earlier guest checkout is still unresolved. Sign out, then reopen your cart to check that order."}/><form method="post" action={siteLogoutHref(ui.locale)}><input type="hidden" name="sessionBinding" value={auth.session?.binding??""}/><Button type="submit">{ui.locale==="vi"?"Đăng xuất để kiểm tra đơn":"Sign out to check the order"}</Button></form></div></main>;
 if(memberRequired&&pendingOwner!=="guest"||(auth.status!=="checking"&&requiredMemberOwner!==null&&owner!==requiredMemberOwner))return <main className="main-content"><div className="container"><DataState kind="error" title={requiredMemberOwner!==null?(ui.locale==="vi"?"Đăng nhập bằng tài khoản đã gửi đơn để tiếp tục.":"Sign in with the account that submitted this order to continue."):(ui.locale==="vi"?"Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.":"Your session expired. Sign in again to continue.")}/><a className="btn" href={siteAuthHref("login",ui.locale,checkoutDestination(currentHref)??checkoutRestartHref(currentHref)??checkoutHref)}>{ui.locale==="vi"?"Đăng nhập":"Sign in"}</a></div></main>;
 if(basePending)return loadingScreen;
 if(resumeProblem&&!recovering&&!intentError)return <main className="main-content"><div className="container"><DataState kind="error" title={error||CHECKOUT_CONTINUATION_COPY[ui.locale].expired} action={{label:CHECKOUT_CONTINUATION_COPY[ui.locale].restart,onClick:()=>{clearCheckoutResume(window);setResumeProblem(false);setError("");}}}/></div></main>;
 if(!buyAgainMode&&!Object.keys(ui.cart).length&&!recovering&&intentOwner===owner&&!intentError)return <main className="main-content"><div className="container"><DataState title={copy.empty} action={{label:copy.explore,onClick:()=>router.push(`/store/${ui.locale}`)}}/></div></main>;
 if(recovering)return <main className="main-content"><div className="container store-commerce"><StorePageHeading title={copy.title} locale={ui.locale}/><StoreSection title={ui.locale==="vi"?"Kiểm tra đơn đã gửi":"Check submitted order"}>{intentProblem}<p>{ui.locale==="vi"?"Chưa xác định được kết quả lần đặt hàng trước. Kiểm tra lại để tiếp tục với đúng đơn đã gửi.":"The previous checkout result is unknown. Check again to continue with the original order."}</p><p>{DELIVERY_COPY[ui.locale].title}: {deliveryDateLabel(recoveryDate)}</p><MoneyLine label={copy.total} value={recoveryTotal===null?"—":money(recoveryTotal)} large/><Button loading={busy} disabled={busy||intentError||intentOwner!==owner} onClick={()=>submit()}>{ui.locale==="vi"?"Kiểm tra lại đơn":"Check previous order"}</Button></StoreSection></div></main>;
 if(buyAgainMode&&sourceMissing&&!intentError)return <main className="main-content"><div className="container store-commerce"><StorePageHeading title={copy.title} locale={ui.locale}/><DataState kind="empty" title={ui.locale==="vi"?"Phiên mua lại không còn hiệu lực":"This buy-again session has ended"} description={ui.locale==="vi"?"Mở đơn hàng của bạn để bắt đầu mua lại.":"Open your order to buy again."} action={{label:ui.locale==="vi"?"Đơn hàng của tôi":"My orders",onClick:()=>router.replace(`/account/${ui.locale}?tab=orders`)}}/></div></main>;
 if(initialPending&&!intentError&&!addressCorrectionAvailable)return loadingScreen;
 const addressPanel=authenticated
  ? addressState==="loading"&&!address?<DataState kind="loading" title={copy.addressLoading}/>
   : addressState==="error"||addressState==="ready"&&address&&!address.shippingAddressVersion?<DataState kind="error" title={copy.addressError} action={{label:copy.retry,onClick:()=>void refreshResource("address")}}/>
   : address?<><StoreRecipientSummary name={address.name} phone={address.phone} address={[address.detail,address.ward,address.city].filter(Boolean).join(", ")} actions={<Button small variant="outline" disabled={!addressEditingSafe} onClick={()=>addressBlocked?requestAddress():openAccount()}><Icon name="edit" size={14}/>{copy.editAddress}</Button>}/>
    {missingContact&&<div><p role="alert">{copyText(ui.locale,missingContact==="phone"?"profile.phoneMissing":"profile.nameMissing")}</p><Button small variant="outline" disabled={!addressEditingSafe} onClick={()=>openAccount(true)}>{copyText(ui.locale,missingContact==="phone"?"profile.addPhone":"profile.addName")}</Button></div>}</>
   :missingContact?<DataState title={copyText(ui.locale,missingContact==="phone"?"profile.phoneMissing":"profile.nameMissing")} action={addressEditingSafe?{label:copyText(ui.locale,missingContact==="phone"?"profile.addPhone":"profile.addName"),onClick:()=>openAccount(true)}:undefined}/>:<DataState title={copy.addressRequired} action={addressEditingSafe?{label:copy.editAddress,onClick:()=>requestAddress()}:undefined}/>
  :<GuestBuyerFields locale={ui.locale} value={guest} areas={areas} loading={quotePending} error={loadError} submitted={guestSubmitted} onRetry={()=>setLoadVersion(value=>value+1)} onChange={setGuest}/>;
 return <main className="main-content"><div className="container store-commerce">
  <StorePageHeading title={copy.title} locale={ui.locale}/>
  <p className="checkout-refresh-status" role="status" aria-live="polite">{updating?(ui.locale==="vi"?"Đang cập nhật thông tin đơn hàng…":"Updating order details…"):""}</p>
  {intentProblem}
  {buyAgainMode&&sourceError&&<div><DataState kind="error" title={buyAgainSession?.owner===owner?sourceError:(ui.locale==="vi"?"Chưa thể kiểm tra sản phẩm. Vui lòng thử lại.":"Products could not be checked. Please try again.")} action={{label:copy.retry,onClick:()=>setSourceVersion(value=>value+1)}}/><a className="btn btn-outline" href={`/store/${ui.locale}`}>{COPY[ui.locale].explore}</a> <a className="btn btn-outline" href={`/account/${ui.locale}?tab=orders`}>{ui.locale==="vi"?"Đơn hàng của tôi":"My orders"}</a></div>}
  {amountOutOfRange&&!basketQuoteError&&<div className="callout" role="alert">{STORE_COPY[ui.locale].amountOutOfRange}</div>}
  {tooManyProducts&&!buyAgainMode&&<div className="callout" role="alert">{copy.tooManyProducts} <Button small variant="plain" onClick={()=>patch({cartOpen:true})}>{copy.cart}</Button></div>}

  <div className="checkout-flow-layout store-checkout" aria-busy={updating}>
   <div className="checkout-flow-main">
    <StoreSection title={copy.recipient}><fieldset disabled={busy||recovering} className="store-recipient-fields">{addressPanel}</fieldset></StoreSection>
    <StoreSection title={DELIVERY_COPY[ui.locale].title}><StoreDeliveryDates locale={ui.locale} calendar={delivery.calendar} selected={delivery.date} disabled={busy||recovering} loading={delivery.calendarLoading} error={!!delivery.calendarError} errorMessage={delivery.calendarError instanceof AccountApiError&&delivery.calendarError.code==="store_membership_frozen"?storeMembershipFrozenMessage(ui.locale):undefined} invalid={delivery.invalidDate} onSelect={date=>{applyingCoupon.current=null;delivery.select(date);setError(requote?copy.changed:"");setVoucherError(null)}} onRetry={delivery.refresh}/></StoreSection>
    <StoreSection title={ui.locale==="vi"?"Sản phẩm":"Products"}>{displayQuote.lines.map(line=>{
     const available=buyAgainMode?undefined:storeAvailability[line.product.id];
     const bounds=storePurchaseBounds(line.product,available);
     const byWeight=line.product.sale_mode==="weight";
     const draft=!buyAgainMode&&byWeight?ui.cartWeightDrafts?.[line.product.id]:undefined;
     const pendingEdit=!!draft&&isPendingCartWeightDraft(draft,line.quantity);
     return <StoreProductRow key={line.product.id} name={line.product.name} image={<Photo src={line.product.primary_image?.url} alt={line.product.name} locale={ui.locale}/>} meta={byWeight?`${pendingEdit?"—":formatStoreWeightKg(line.quantity,ui.locale)} × ${money(line.product.retail_price_vnd)}/kg`:
     `${line.quantity} × ${formatUnitSize(line.product.unit_size)} ${line.product.unit_label}`}
     amount={pendingEdit?"—":money(byWeight?line.cashSubtotalVnd:line.quantity*line.product.retail_price_vnd)}
     actions={authenticated&&quota.active&&line.product.sale_mode!=="weight"&&line.product.csa_quota_group?<>
      <label className="csa-apply" style={{visibility:quotePending?"hidden":"visible"}}><input type="checkbox" checked={!!useQuota[line.product.id]} disabled={busy||quotePending||requoteState==="loading"} onChange={event=>buyAgainMode?setBuyAgainCSA({...buyAgainCSA,[line.product.id]:event.target.checked}):patch({applyCSA:{...ui.applyCSA,[line.product.id]:event.target.checked}})}/><span>{!line.useQuota?copy.quota:line.quotaQuantity===0?copy.quotaInsufficient:`${copy.quotaPoints.replace("{points}",String(line.quotaUnits))}${line.cashQuantity>0?` · ${copy.quotaPartial} ${money(line.cashSubtotalVnd)}`:""}`}</span></label>
    </>:undefined}>
      {!buyAgainMode&&ui.cartProductState[line.product.id]==="error"&&<DataState kind="error" compact title={copy.refreshError} action={{label:copy.retry,onClick:()=>retryCartProduct(line.product.id)}}/>}
      {!buyAgainMode&&ui.cartProductState[line.product.id]==="unavailable"&&<DataState kind="error" compact title={copy.unavailable} action={{label:copy.remove,onClick:()=>updateCart(line.product.id,-ui.cart[line.product.id].quantity)}}/>}
      {!buyAgainMode&&ui.cartProductNotice[line.product.id]&&<div className="help-error" role="status">{ui.cartProductNotice[line.product.id]==="sale_configuration_changed"?saleConfigurationNotice(line.product,ui.locale):ui.cartProductNotice[line.product.id]==="price_changed"?copy.priceChanged:copy.stockChanged}<Button small variant="plain" onClick={()=>acknowledgeCartProduct(line.product.id)}>{copy.acknowledge}</Button></div>}
      {buyAgainMode&&buyAgainSession?.products?.[line.product.id]?.saleConfigurationReview&&<div className="help-error" role="status">{buyAgainSession.products[line.product.id].saleConfigurationReview?.kind==="sale_mode_changed"?STORE_COPY[ui.locale].saleModeChanged:saleConfigurationNotice(line.product,ui.locale)}
       {buyAgainSession.products[line.product.id].saleConfigurationReview?.kind==="sale_configuration_changed"&&<Button small variant="plain" disabled={requoteState==="loading"||requoteState==="error"} onClick={()=>{
        if(busy||recovering)return;
        try{
         const next=updateBuyAgain(window.sessionStorage,buyAgainSession,current=>{
          const entry=current.products?.[line.product.id];
          if(!entry)return current;
          const accepted=acknowledgeCartSaleConfiguration(entry,line.product.sale_configuration_fingerprint);
          return accepted===entry?current:{...current,products:{...current.products,[line.product.id]:accepted}};
         });
         if(next)setBuyAgainSession(next);else setSourceMissing(true);
        }catch{setIntentError(true);}
       }}>{copy.acknowledge}</Button>}
      </div>}
      {pendingEdit?<DataState kind="error" compact title={ui.locale==="vi"?"Cần chỉnh khối lượng trong giỏ hàng.":"Adjust the weight in your cart."}
       action={{label:copy.cart,onClick:()=>patch({cartOpen:true})}}/>:!isStorePurchaseQuantity(line.quantity,bounds)&&<DataState kind="error" compact
       title={line.product.sale_mode==="weight"?(bounds.max>0?storeWeightQuantityError(line.quantity,bounds,ui.locale):storeWeightAvailability(bounds,available===null?0:available??line.product.available_quantity,ui.locale)):line.product.available_quantity===0?copy.out:copy.stockChanged}
       action={buyAgainMode?undefined:{label:copy.cart,onClick:()=>patch({cartOpen:true})}}/>}
    </StoreProductRow>})}{!buyAgainMode&&Object.keys(ui.cart).filter(id=>!products.some(product=>product.id===id)).map(id=><DataState key={id} kind="error" compact title={ui.cartProductState[id]==="sale_mode_changed"?STORE_COPY[ui.locale].saleModeChanged:copy.unavailable} action={{label:copy.remove,onClick:()=>updateCart(id,-ui.cart[id].quantity)}}/>)}</StoreSection>
    {!quotePending&&shippingResolved&&provinceCode&&wardCode&&!supported&&!shippingError&&<div className="callout" role="alert">{copy.unsupported}</div>}
    {requoteState==="error"&&<DataState kind="error" title={copy.loadFailed} action={{label:copy.retry,onClick:()=>void refreshRequote()}}/>}
    {loadError&&authenticated&&<DataState kind="error" title={copy.loadFailed} action={{label:copy.retry,onClick:()=>setLoadVersion(value=>value+1)}}/>}
    {shippingError&&<DataState kind="error" title={copy.loadFailed} action={{label:copy.retry,onClick:()=>setShippingVersion(value=>value+1)}}/>}
    {!!delivery.error&&(basketQuoteError||!appliedCoupon)&&!requote&&<DataState compact kind="error"
     title={basketQuoteError??(quoteErrorCode==="store_membership_frozen"?storeMembershipFrozenMessage(ui.locale):DELIVERY_COPY[ui.locale].quoteFailed)}
     action={basketQuoteError&&!buyAgainMode?{label:copy.cart,onClick:()=>patch({cartOpen:true})}:{label:copy.retry,onClick:()=>void requestVerifiedQuote().catch(()=>{})}}/>}
    {error&&<div className="callout" role="alert">{error}</div>}
   </div>
   <StoreSection as="aside" className="store-summary" title={ui.locale==="vi"?"Đơn hàng của bạn":"Your order"}>
    <StoreSummaryAmounts totalLabel={ui.locale==="vi"?"Tổng đơn hàng":"Order total"} locale={ui.locale} goods={pendingWeightEdit?"—":money(displayQuote.goodsValueVnd)} shipping={displayShipping===null?"—":freeCompanion?copy.freeShipping:displayShipping===0?(ui.locale==="vi"?"Miễn phí":"Free"):money(displayShipping)} benefit={authenticated&&displayQuote.quotaValueVnd>0?`−${money(displayQuote.quotaValueVnd)}`:undefined} reserveBenefit={authenticated&&quota.active&&displayQuote.lines.some(line=>!!line.product.csa_quota_group)} total={displayTotal===null?"—":money(displayTotal)} voucher={voucherSummary?.coupon?{code:voucherSummary.coupon.code,discount:`−${money(voucherSummary.discountAmountVnd)}`}:undefined} cashSubtotal={voucherSummary?money(voucherSummary.subtotalVnd):undefined} discounts={
    <div className="store-discount-code">
     <DiscountCodeField id="storeDiscountCode" locale={ui.locale} value={authenticated?discountCode:""} disabled={!authenticated||busy} loading={voucherLoading} applyDisabled={!ready||saleReviewPending||!selectedDay||delivery.invalidDate||!!delivery.calendarError} error={voucherError??(appliedCoupon&&delivery.error&&!basketQuoteError?voucherMessage(delivery.error,ui.locale):undefined)} signInHref={!authenticated?siteAuthHref("login",ui.locale,`/store/checkout/${ui.locale}${buyAgainMode||buyAgainRequested?"?source=buy-again":""}`):undefined} onChange={value=>{if(busy||intent.current)return;applyingCoupon.current=null;setDiscountDraft({owner,code:value});setAppliedCoupon(null);setVoucherError(null)}} onClear={removeVoucher} onApply={()=>void applyVoucher()}/>
    </div>}/>
   <div className="checkout-flow-actions store-checkout-actions">
    {requote&&<Button variant="outline" disabled={busy||requoteState!=="ready"||!ready} onClick={()=>{setRequote(null);setError("")}}>{copy.acceptQuote}</Button>}
    <Button loading={busy||delivery.quoteLoading} disabled={!addressPrerequisite&&(busy||!ready||!selectedDay||delivery.invalidDate||!!delivery.calendarError||voucherLoading||!voucherReady||intentError||intentOwner!==owner||!!requote||pendingOwner!==null&&pendingOwner!==owner)} onClick={()=>addressPrerequisite?requestAddress(true):submit()}>{copy.confirm}<Icon name="arrow" size={17}/></Button>
   </div>
   </StoreSection>
  </div>
 </div>{addressPrompt&&<ShippingAddressRequiredDialog locale={ui.locale} returnRef={addressTrigger} onClose={()=>retireAddressDialog(addressPrompt)} onEditAddress={()=>openAccount(false,addressPrompt)}/>}</main>;
}
