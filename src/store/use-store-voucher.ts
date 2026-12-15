"use client";

import {useState} from "react";
import {AccountApiError} from "@/account/account-api";

const emptyCode={draft:"",applied:"",error:""};

export function codeRefusal(failure:unknown){
 if(!(failure instanceof AccountApiError))return null;
 if(failure.status===429)return "coupon_throttled";
 return failure.status===400&&failure.code.startsWith("coupon_")?failure.code:null;
}

/** Own only the buyer's input. The delivery quote owns all verified amounts. */
export function useStoreVoucher(owner:string,authenticated:boolean){
 const [state,setState]=useState({owner,...emptyCode});
 const code=authenticated&&state.owner===owner?state:emptyCode;
 return {
  ...code,
  change:(draft:string)=>setState({owner,...emptyCode,draft}),
  clear:()=>setState({owner,...emptyCode}),
  refuse:(error:string,draft=code.draft)=>setState({owner,draft,applied:"",error}),
  restore:(applied:string)=>setState({owner,draft:applied,applied,error:""}),
  apply:(retry:()=>void)=>{
   const applied=code.draft.trim();
   if(!authenticated||!applied)return;
   if(applied===code.applied){retry();return;}
   setState({owner,draft:code.draft,applied,error:""});
  },
 };
}
