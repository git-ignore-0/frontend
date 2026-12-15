"use client";
import {useId,type RefObject} from "react";
import {ResponsiveDialog} from "@/components/overlays/OverlayPrimitives";
import {Button} from "@/components/UI";
import {PURCHASE_PREREQUISITE_COPY} from "@/data/purchase-prerequisite-copy";
import type {Locale} from "@/types";

/** Presentation only. The caller owns readiness, draft, navigation and mutations. */
export function ShippingAddressRequiredDialog({locale,onEditAddress,onClose,returnRef}:{locale:Locale;onEditAddress:()=>void;onClose:()=>void;returnRef?:RefObject<HTMLElement|null>}){
 const copy=PURCHASE_PREREQUISITE_COPY[locale],descriptionId=useId();
 return <ResponsiveDialog title={copy.addressTitle} closeLabel={copy.close} descriptionId={descriptionId} onClose={onClose} returnRef={returnRef}>
  <p id={descriptionId} className="nfv-auth-intro">{copy.addressDescription}</p>
  <div className="nfv-auth-actions"><Button onClick={onEditAddress}>{copy.addressAction}</Button><Button variant="outline" onClick={onClose}>{copy.cancel}</Button></div>
 </ResponsiveDialog>;
}
