"use client";
import {useId,type RefObject} from "react";
import {ResponsiveDialog} from "@/components/overlays/OverlayPrimitives";
import {Button} from "@/components/UI";
import {GuestAuthActions} from "./GuestAuthActions";
import {PURCHASE_PREREQUISITE_COPY} from "@/data/purchase-prerequisite-copy";
import type {Locale} from "@/types";

export function SignInRequiredDialog({locale,returnTo,onClose,returnRef}:{locale:Locale;returnTo:string;onClose:()=>void;returnRef?:RefObject<HTMLElement|null>}){
 const copy=PURCHASE_PREREQUISITE_COPY[locale],descriptionId=useId();
 return <ResponsiveDialog title={copy.signInTitle} closeLabel={copy.close} descriptionId={descriptionId} onClose={onClose} returnRef={returnRef}>
  <p id={descriptionId} className="nfv-auth-intro">{copy.signInDescription}</p>
  <GuestAuthActions locale={locale} returnTo={returnTo}/>
  <div className="csa-purchase-actions"><Button variant="plain" onClick={onClose}>{copy.cancel}</Button></div>
 </ResponsiveDialog>;
}
