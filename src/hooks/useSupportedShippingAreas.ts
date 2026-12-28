"use client";

import {useCallback,useEffect,useState} from "react";
import {getSupportedShippingAreas} from "@/account/shipping-service";
import type {SupportedShippingProvince} from "@/account/shipping-address-model";
import type {Locale} from "@/types";

/** The areas are not read again within this time. */
const KEPT_MS=60_000;
const kept=new Map<Locale,{areas:SupportedShippingProvince[];at:number}>();

/** For when Core refuses an area of the list: the next form reads the areas again. */
export function forgetShippingAreas(){
  kept.clear();
}

export async function readShippingAreas(locale:Locale,signal?:AbortSignal){
  const known=kept.get(locale);
  if(known&&Date.now()-known.at<KEPT_MS)return known.areas;
  const areas=await getSupportedShippingAreas(locale,signal);
  kept.set(locale,{areas,at:Date.now()});
  return areas;
}

export function useSupportedShippingAreas(locale:Locale){
  const [result,setResult]=useState<{key:string;areas:SupportedShippingProvince[];error:boolean}>({key:"",areas:[],error:false});
  const [attempt,setAttempt]=useState(0);
  const retry=useCallback(()=>{forgetShippingAreas();setAttempt(value=>value+1)},[]);
  const key=`${locale}:${attempt}`;

  useEffect(()=>{
    const controller=new AbortController();
    void readShippingAreas(locale,controller.signal).then(value=>{
      if(!controller.signal.aborted)setResult({key,areas:value,error:false});
    }).catch(()=>{
      if(!controller.signal.aborted)setResult({key,areas:[],error:true});
    });
    return()=>controller.abort();
  },[key,locale]);

  if(result.key!==key)return {areas:[],loading:true,error:false,retry};
  return {areas:result.areas,loading:false,error:result.error,retry};
}
