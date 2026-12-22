"use client";

import {useCallback,useRef} from "react";
import {Icon} from "@/components/UI";
import type {Locale} from "@/types";

const COPY={vi:{add:"Thêm ảnh",remove:"Bỏ ảnh"},en:{add:"Add photo",remove:"Remove photo"}} as const;

function Preview({file,locale,disabled,onRemove}:{file:File;locale:Locale;disabled:boolean;onRemove:()=>void}){
 // The address lives as long as the element shows this file.
 const show=useCallback((node:HTMLImageElement)=>{
  const url=URL.createObjectURL(file);
  node.src=url;
  return ()=>URL.revokeObjectURL(url);
 },[file]);
 const label=`${COPY[locale].remove} ${file.name}`;
 return <div className="store-photo-tile">
  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of a file that is not uploaded yet */}
  <img ref={show} alt={file.name}/>
  <button type="button" className="store-photo-remove" aria-label={label} title={label} disabled={disabled} onClick={onRemove}><Icon name="close" size={12}/></button>
 </div>;
}

/** Thumbnails of the chosen photos and a tile to add more, in place of the browser's file field. */
export function StorePhotoPicker({id,locale,files,max,disabled,onChange}:{id:string;locale:Locale;files:File[];max:number;disabled:boolean;onChange:(files:File[])=>void}){
 const input=useRef<HTMLInputElement>(null);
 return <div className="store-photo-picker">
  {files.map((file,index)=><Preview key={`${index}-${file.name}-${file.lastModified}`} file={file} locale={locale} disabled={disabled} onRemove={()=>onChange(files.filter((_,other)=>other!==index))}/>)}
  {files.length<max&&<button type="button" id={id} className="store-photo-add" disabled={disabled} onClick={()=>input.current?.click()}><Icon name="plus" size={18}/><span>{COPY[locale].add}</span></button>}
  <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,image/webp" disabled={disabled} onChange={event=>{
   const chosen=[...event.target.files??[]];
   event.target.value="";
   if(chosen.length)onChange([...files,...chosen]);
  }}/>
 </div>;
}
