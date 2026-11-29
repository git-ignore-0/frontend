"use client";
import {useEffect,useState,type FormEvent} from "react";
import {ActionLink,Button,DataState,Icon,Section} from "@/components/UI";
import {StoreRecipientSummary} from "@/components/store/StorePrimitives";
import {ShippingAddressFields} from "@/components/account/ShippingAddressFields";
import {useNFV} from "@/state/NFVContext";
import {formatAddress} from "@/lib/format";
import {formatVietnamPhone} from "@/lib/phone-number";
import {copyText} from "@/data/account-copy";
import {siteAccountHref} from "@/auth/site-auth";
import {profileBirthDate} from "@/screens/profile-presentation";
import {reviewShippingAddress,type ShippingAddressDraft} from "@/account/shipping-address-model";
import {useSupportedShippingAreas} from "@/hooks/useSupportedShippingAreas";
import {accountCheckoutContinuation,accountCheckoutReturnTo,clearAccountCheckout,checkoutResumeHref,type CheckoutContinuation} from "@/account/checkout-continuation";
import {CHECKOUT_CONTINUATION_COPY} from "@/data/checkout-continuation-copy";
import type {Address,Locale} from "@/types";

const ADDRESS_COPY={
 vi:{title:"Địa chỉ",edit:"Chỉnh sửa",add:"Thêm địa chỉ",saved:"Đã cập nhật địa chỉ",empty:"Chưa có địa chỉ",emptyBody:"Thêm địa chỉ để sử dụng khi mua hàng hoặc đăng ký CSA.",addTitle:"Thêm địa chỉ",editTitle:"Chỉnh sửa địa chỉ",province:"Tỉnh / thành phố *",chooseProvince:"Chọn tỉnh/thành phố",ward:"Xã / phường *",chooseProvinceFirst:"Chọn tỉnh/thành phố trước",chooseWard:"Chọn xã/phường",detail:"Địa chỉ cụ thể *",detailPlaceholder:"Số nhà, ngõ/ngách, đường, thôn/xóm",loadingAddress:"Đang tải địa chỉ...",loadingAreas:"Đang tải khu vực hỗ trợ...",areasError:"Không tải được khu vực giao hàng.",addressError:"Không tải được địa chỉ.",saveError:"Không thể lưu địa chỉ. Vui lòng kiểm tra và thử lại.",unsupported:"Khu vực này hiện không còn được hỗ trợ. Vui lòng cập nhật địa chỉ.",retry:"Thử lại",invalid:"Vui lòng điền đầy đủ thông tin hợp lệ.",save:"Lưu địa chỉ",cancel:"Hủy"},
 en:{title:"Address",edit:"Edit",add:"Add address",saved:"Address updated",empty:"No address",emptyBody:"Add an address to use for purchases or CSA registration.",addTitle:"Add address",editTitle:"Edit address",province:"Province / city *",chooseProvince:"Choose a province/city",ward:"Ward / commune *",chooseProvinceFirst:"Choose a province/city first",chooseWard:"Choose a ward/commune",detail:"Detailed address *",detailPlaceholder:"House number, street, village or neighborhood",loadingAddress:"Loading address...",loadingAreas:"Loading supported areas...",areasError:"Delivery areas could not be loaded.",addressError:"The address could not be loaded.",saveError:"The address could not be saved. Check it and try again.",unsupported:"This area is no longer supported. Please update the address.",retry:"Try again",invalid:"Please complete all required fields with valid information.",save:"Save address",cancel:"Cancel"}
} satisfies Record<Locale,Record<string,string>>;

export function ProfileView(){
 const {data,ui}=useNFV();
 const p=data.profile;
 const editHref=siteAccountHref(ui.locale,`/account/${ui.locale}?tab=profile`);
 const missing=copyText(ui.locale,"common.na");
 return <Section title={copyText(ui.locale,"profile.title")} description={copyText(ui.locale,"profile.description")} actions={<ActionLink small href={editHref}><Icon name="edit" size={14}/> {copyText(ui.locale,"profile.edit")}</ActionLink>}>
   <div className="acc-profile-info"><div><span>{copyText(ui.locale,"profile.name")}</span><strong>{p.name||missing}</strong></div><div><span>{copyText(ui.locale,"profile.phone")}</span><strong>{formatVietnamPhone(p.phone)||missing}</strong></div><div><span>{copyText(ui.locale,"profile.birthDate")}</span><strong>{profileBirthDate(p.dateOfBirth,ui.locale)||missing}</strong></div><div><span>{copyText(ui.locale,"profile.email")}</span><strong>{p.email||copyText(ui.locale,"profile.noEmail")}</strong></div></div>
 </Section>;
}

export function AddressView({draft,onDraftChange,active=true}:{draft:ShippingAddressDraft|null;onDraftChange:(draft:ShippingAddressDraft|null)=>void;active?:boolean}){
 const {data,ui,patch,setData,act,call,refreshResource,accountSessionKey}=useNFV();
 const [continuation,setContinuation]=useState<CheckoutContinuation|null>(null);
 const [returnError,setReturnError]=useState("");
 const [returnVersion,setReturnVersion]=useState(0);
 const search=typeof window!=="undefined"?window.location.search:"";
 const checkoutCopy=CHECKOUT_CONTINUATION_COPY[ui.locale];
 useEffect(()=>{
   const resume=(event:PageTransitionEvent)=>{if(event.persisted)setReturnVersion(value=>value+1);};
   window.addEventListener("pageshow",resume);return()=>window.removeEventListener("pageshow",resume);
 },[]);
 useEffect(()=>{
   if(!active||!data.authenticated||!accountSessionKey)return;
   let current=true;
   queueMicrotask(()=>{if(current)try{
     const value=accountCheckoutContinuation(window.sessionStorage,accountSessionKey,ui.locale,window.location.search);
     setContinuation(value);
     if(new URLSearchParams(window.location.search).has("checkout")&&!value){setReturnError(checkoutCopy.expired);clearAccountCheckout(window);}
   }catch{setContinuation(null);setReturnError(checkoutCopy.storageError);clearAccountCheckout(window);}});
   return()=>{current=false};
 },[active,data.authenticated,accountSessionKey,ui.locale,search,returnVersion,checkoutCopy]);
 const currentContinuation=active&&data.authenticated&&continuation?.owner===accountSessionKey&&accountCheckoutReturnTo(ui.locale,search)&&new URLSearchParams(search).get("checkout")===continuation.id?continuation:null;
 const returnToCheckout=()=>{
   if(!currentContinuation)return;
   try{
     if(window.location.pathname!==`/account/${ui.locale}`)return;
     const current=accountCheckoutContinuation(window.sessionStorage,accountSessionKey,ui.locale,window.location.search);
     if(current?.id===currentContinuation.id)window.location.assign(checkoutResumeHref(current));
     else{setContinuation(null);setReturnError(checkoutCopy.expired);clearAccountCheckout(window);}
   }catch{setReturnError(checkoutCopy.storageError);}
 };
 const copy=ADDRESS_COPY[ui.locale];
 const address=data.shippingAddress;
 const status=ui.accountFetchState.address;
 const initial:ShippingAddressDraft={
   name:data.profile.name||address?.name||"",phone:formatVietnamPhone(data.profile.phone||address?.phone||""),
   provinceCode:address?.isSupported===false?"":address?.provinceCode??"",
   wardCode:address?.isSupported===false?"":address?.wardCode??"",address:address?.detail??"",
 };
 return <Section className="acc-single-address" title={draft?(address?copy.editTitle:copy.addTitle):copy.title}
   actions={status!=="loading"&&status!=="error"&&!draft&&<Button small variant="outline" onClick={()=>{onDraftChange(initial);patch({error:""});}}><Icon name={address?"edit":"plus"} size={14}/> {address?copy.edit:copy.add}</Button>}>
   {currentContinuation&&<p role="status">{checkoutCopy.context} <Button small variant="plain" disabled={ui.busyKeys.includes("save:address")} onClick={returnToCheckout}>{checkoutCopy.back}</Button></p>}
   {returnError&&<p className="help-error" role="alert">{returnError}</p>}
   {status==="loading"&&<DataState kind="loading" title={copy.loadingAddress}/>}
   {status==="error"&&<DataState kind="error" title={copy.addressError} action={{label:copy.retry,onClick:()=>void refreshResource("address")}}/>}
   {draft?<AddressEditor initial={initial} value={draft} onChange={onDraftChange} saveBlocked={status!=="ready"}
     isNew={!address} cancel={()=>{onDraftChange(null);patch({error:""});returnToCheckout();}} busy={ui.busyKeys.includes("save:address")} save={async value=>{
       await act("save:address",async()=>{
         const result=await call<Address>("saveShippingAddress",value);
         if(!result.isSupported||!result.provinceCode?.trim()||!result.wardCode?.trim()||!result.detail.trim())throw Error("shipping_area_unsupported");
         return result;
       },copy.saved,result=>{
         if(result){setData(s=>({...s,shippingAddress:result}));onDraftChange(null);returnToCheckout();}
       },accountSessionKey);
     }} saveError={ui.error?copy.saveError:""}/>:status!=="loading"&&status!=="error"&&(address?<div className="acc-one-address-display"><StoreRecipientSummary name={address.name} phone={address.phone} address={formatAddress(address)}/>
{address.isSupported===false&&<p className="help-error" role="alert">{copy.unsupported}</p>}</div>:
    <DataState icon="pin" title={copy.empty} description={copy.emptyBody}/>)}
 </Section>;
}

function AddressEditor({initial,value,onChange,isNew,cancel,save,busy,saveError,saveBlocked=false}:{initial:ShippingAddressDraft;value:ShippingAddressDraft;onChange:(value:ShippingAddressDraft)=>void;isNew:boolean;cancel:()=>void;save:(v:Address)=>Promise<void>;busy:boolean;saveError:string;saveBlocked?:boolean}){
 const {ui}=useNFV();
 const copy=ADDRESS_COPY[ui.locale];
 const shipping=useSupportedShippingAreas(ui.locale);
 const [submitted,setSubmitted]=useState(false);
 const review=reviewShippingAddress(value,shipping.areas,{requireContact:false});
 const changed=isNew||value.provinceCode!==initial.provinceCode||value.wardCode!==initial.wardCode||value.address!==initial.address;
 const submit=()=>{setSubmitted(true);if(busy||saveBlocked||shipping.loading||shipping.error||!review.value||!changed)return;const province=shipping.areas.find(item=>item.code===review.value?.provinceCode),ward=province?.wards.find(item=>item.code===review.value?.wardCode);if(!province||!ward)return;void save({name:review.value.name,phone:review.value.phone,city:province.name,ward:ward.name,detail:review.value.address,provinceCode:province.code,wardCode:ward.code,isSupported:true,isDefault:true});};
 return <form id="accountAddressForm" className="acc-editor acc-one-address-form" noValidate onSubmit={(event:FormEvent)=>{event.preventDefault();submit();}}>
   <fieldset className="acc-form-grid" disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}><ShippingAddressFields locale={ui.locale} value={value} areas={shipping.areas} loading={shipping.loading} error={shipping.error} missing={submitted?review.missing:[]} onRetry={shipping.retry} onChange={onChange} copy={{province:copy.province,chooseProvince:copy.chooseProvince,ward:copy.ward,chooseProvinceFirst:copy.chooseProvinceFirst,chooseWard:copy.chooseWard,address:copy.detail,addressPlaceholder:copy.detailPlaceholder,loading:copy.loadingAreas,loadError:copy.areasError,retry:copy.retry}}/></fieldset>
   {submitted&&!review.complete&&<div className="help-error" role="alert">{copy.invalid}</div>}{saveError&&<div className="help-error" role="alert">{saveError}</div>}<div className="acc-form-actions"><Button type="submit" small loading={busy} disabled={busy||saveBlocked||shipping.loading||shipping.error||!review.complete||!changed}>{copy.save}</Button><Button variant="outline" small disabled={busy} onClick={cancel}>{copy.cancel}</Button></div>
 </form>;
}
