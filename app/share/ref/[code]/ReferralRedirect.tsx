"use client";

import {useEffect,useRef} from "react";

export function ReferralRedirect({href}:{href:string}){
  const lastTarget=useRef<string|null>(null);
  useEffect(()=>{
    if(lastTarget.current===href)return;
    lastTarget.current=href;
    window.location.replace(href);
  },[href]);
  return null;
}
