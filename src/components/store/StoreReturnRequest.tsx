"use client";

import {useRef,useState,type FormEvent} from "react";
import {AccountApiError} from "@/account/account-api";
import {Button,FormTextarea} from "@/components/UI";
import {StorePhotoPicker} from "@/components/store/StorePhotoPicker";
import {shrinkPhoto} from "@/lib/shrink-photo";
import {requestStoreReturn} from "@/store/store-order-service";
import {useStoreSession} from "@/store/use-store-session";
import type {Locale} from "@/types";

const MAX_PHOTOS=3;
const COPY={
 vi:{open:"Yêu cầu trả hàng",reason:"Lý do trả hàng",images:`Ảnh sản phẩm (1–${MAX_PHOTOS} ảnh)`,submit:"Gửi yêu cầu",close:"Đóng",
  missing:`Nhập lý do và chọn từ 1 đến ${MAX_PHOTOS} ảnh.`,failed:"Chưa gửi được yêu cầu. Vui lòng thử lại.",
  image:"Ảnh không dùng được. Chọn ảnh JPEG, PNG hoặc WebP, mỗi ảnh tối đa 8 MB.",
  closed:"Đã quá 48 giờ kể từ khi giao hàng.",changed:"Đơn hàng đã thay đổi."},
 en:{open:"Request a return",reason:"Reason for the return",images:`Product photos (1–${MAX_PHOTOS})`,submit:"Send request",close:"Close",
  missing:`Enter a reason and choose 1 to ${MAX_PHOTOS} photos.`,failed:"The request was not sent. Please try again.",
  image:"A photo cannot be used. Choose JPEG, PNG or WebP files of up to 8 MB each.",
  closed:"More than 48 hours have passed since delivery.",changed:"The order has changed."},
} as const;
/** Core refused for good: show why. */
const FINAL:Record<string,"closed"|"changed">={store_return_window_closed:"closed",store_return_exists:"changed",store_order_state_conflict:"changed"};

export function StoreReturnRequest({locale,orderId,isCurrent,onChanged}:{locale:Locale;orderId:string;isCurrent:()=>boolean;onChanged:()=>void}){
 const copy=COPY[locale],storeRequest=useStoreSession();
 const [open,setOpen]=useState(false),[reason,setReason]=useState(""),[images,setImages]=useState<File[]>([]);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 // Kept while the content is unchanged, so sending again cannot create a second request.
 const key=useRef<string|null>(null);
 const edit=(apply:()=>void)=>{key.current=null;setError("");apply()};
 const submit=async(event:FormEvent)=>{
  event.preventDefault();
  if(!reason.trim()||images.length<1||images.length>MAX_PHOTOS){setError(copy.missing);return}
  key.current??=crypto.randomUUID();
  const idempotencyKey=key.current;
  setBusy(true);setError("");
  try{
   // One at a time: decoding several large photos at once can exhaust a phone's memory.
   const photos:Blob[]=[];
   for(const image of images)photos.push(await shrinkPhoto(image));
   const input={idempotencyKey,reason:reason.trim(),images:photos};
   await storeRequest(()=>requestStoreReturn(orderId,input,isCurrent),undefined,isCurrent);
   onChanged();
  }catch(failure){
   const code=failure instanceof AccountApiError?failure.code:"";
   setError(code==="store_return_image_invalid"||code==="payload_too_large"?copy.image:copy[FINAL[code]??"failed"]);
   // A closed window stays on screen: reading the order again would remove this form and its message.
   if(FINAL[code]==="changed")onChanged();
  }finally{setBusy(false)}
 };
 if(!open)return <div className="store-order-actions"><Button variant="outline" onClick={()=>setOpen(true)}>{copy.open}</Button></div>;
 return <form className="store-return-form" onSubmit={event=>void submit(event)}>
  <strong className="store-order-status-title">{copy.open}</strong>
  <label className="label" htmlFor="storeReturnReason">{copy.reason}</label>
  <FormTextarea id="storeReturnReason" rows={3} maxLength={1000} value={reason} disabled={busy} onChange={event=>edit(()=>setReason(event.target.value))}/>
  <label className="label" htmlFor="storeReturnImages">{copy.images}</label>
  <StorePhotoPicker id="storeReturnImages" locale={locale} files={images} max={MAX_PHOTOS} disabled={busy} onChange={files=>edit(()=>setImages(files))}/>
  {error&&<p className="help-error" role="alert">{error}</p>}
  <div className="store-order-actions">
   <Button type="submit" loading={busy}>{copy.submit}</Button>
   <Button variant="plain" disabled={busy} onClick={()=>setOpen(false)}>{copy.close}</Button>
  </div>
 </form>;
}
