"use client";

import {useEffect,useRef,useState,type ReactNode} from "react";
import {useAuth} from "@/auth/AuthProvider";
import {getSession,isUnauthorized} from "@/auth/auth-service";
import {SignInRequiredDialog} from "@/components/auth/SignInRequiredDialog";
import {Button} from "@/components/UI";
import type {Locale} from "@/types";

type Entry={status:"checking"|"login"|"error";href:string};
export type PurchaseButton=(href:string,label:ReactNode)=>ReactNode;

export function useCsaPurchaseEntry(locale:Locale){
  const auth=useAuth();
  const [entry,setEntry]=useState<Entry|null>(null);
  const trigger=useRef<HTMLElement|null>(null);
  const generation=useRef(0);
  useEffect(()=>()=>{generation.current++;},[locale]);

  async function choose(href:string,button:HTMLButtonElement){
    trigger.current=button;
    if(auth.status==="guest"||auth.status==="expired"){
      setEntry({status:"login",href});
      return;
    }
    const request=++generation.current;
    const current=()=>generation.current===request;
    setEntry({status:"checking",href});
    try{
      const session=await getSession(current);
      if(!current())return;
      if(session){
        setEntry(null);
        window.location.assign(href);
      }
      else setEntry({status:"login",href});
    }catch(error){
      if(!current())return;
      const changed=error&&typeof error==="object"&&"code" in error&&error.code==="session_changed";
      if(isUnauthorized(error))auth.expire();
      else if(!changed){
        setEntry({status:"error",href});
        return;
      }
      setEntry({status:"login",href});
    }
  }

  const purchaseButton:PurchaseButton=(href,label)=>
    <Button disabled={auth.status==="checking"||entry?.status==="checking"}
      loading={entry?.status==="checking"&&entry.href===href}
      onClick={event=>choose(href,event.currentTarget)}>
      {entry?.status==="error"&&entry.href===href?(locale==="vi"?"Thử lại":"Retry"):label}
    </Button>;
  const dialog=entry?.status==="login"
    ?<SignInRequiredDialog locale={locale} returnTo={entry.href} returnRef={trigger} onClose={()=>setEntry(null)}/>
    :null;
  return {purchaseButton,dialog};
}
