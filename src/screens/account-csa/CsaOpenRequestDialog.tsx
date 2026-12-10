"use client";
import {useId} from "react";
import {ResponsiveDialog} from "@/components/overlays/OverlayPrimitives";
import {ActionLink,Button} from "@/components/UI";
import {PURCHASE_PREREQUISITE_COPY} from "@/data/purchase-prerequisite-copy";
import {csaRequestHref} from "@/lib/csa-navigation";
import type {Locale} from "@/types";

/** Presentation only: the purchase page is for buying, so an unfinished request is pointed to, never shown here. */
export function CsaOpenRequestDialog({locale,requestCode,onClose}:{locale:Locale;requestCode:string;onClose:()=>void}){
 const copy=PURCHASE_PREREQUISITE_COPY[locale],descriptionId=useId();
 return <ResponsiveDialog title={copy.openRequestTitle} closeLabel={copy.close} descriptionId={descriptionId} onClose={onClose}>
  <p id={descriptionId} className="nfv-auth-intro">{copy.openRequestDescription}</p>
  <div className="nfv-auth-actions"><ActionLink href={csaRequestHref(requestCode,locale)}>{copy.openRequestView}</ActionLink><Button variant="outline" onClick={onClose}>{copy.openRequestLater}</Button></div>
 </ResponsiveDialog>;
}
