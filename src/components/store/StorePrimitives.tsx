import type {ReactNode} from "react";
import {Icon,MoneyLine} from "@/components/UI";
import {formatVietnamPhone} from "@/lib/phone-number";
import type {Locale} from "@/types";

export function StoreSection({title,children,className="",as:Tag="section"}:{title:string;children:ReactNode;className?:string;as?:"section"|"aside"}){
 return <Tag className={`store-panel ${className}`}><h2 className="store-panel-title">{title}</h2>{children}</Tag>;
}

export function StorePageHeading({title,locale,parent,children}:{title:string;locale:Locale;parent?:{href:string;label:string};children?:ReactNode}){
 const destination=parent??{href:`/store/${locale}`,label:locale==="vi"?"Cửa hàng":"Store"};
 return <>
  <nav className="breadcrumbs store-page-breadcrumb" aria-label={locale==="vi"?"Đường dẫn điều hướng":"Breadcrumb"}>
   <a className="store-page-parent" href={destination.href}>{destination.label}</a>
   <span className="store-page-breadcrumb-current" aria-current="page"><Icon name="chev" size={13}/><span>{title}</span></span>
  </nav>
  <div className="store-page-heading"><h1>{title}</h1>{children}</div>
 </>;
}

export function StoreProductRow({name,image,meta,amount,actions,children}:{name:string;image:ReactNode;meta:ReactNode;amount:string;actions?:ReactNode;children?:ReactNode}){
 return <div className="store-product-row"><span className="store-product-image">{image}</span><div className="store-product-description"><strong>{name}</strong><div className="store-product-meta">{meta}</div></div><div className="store-product-purchase"><strong className="price store-product-amount">{amount}</strong>{actions&&<div className="store-product-actions">{actions}</div>}</div>{children&&<div className="store-product-options">{children}</div>}</div>;
}

export function StoreRecipientSummary({name,phone,address,actions}:{name:string;phone:string;address:string;actions?:ReactNode}){
 return <div className="store-recipient-summary"><div className="store-recipient-contact"><strong>{name}</strong><span>{formatVietnamPhone(phone)}</span></div><p className="store-recipient-location"><Icon name="pin" size={16}/><span>{address}</span></p>{actions&&<div className="store-address-actions">{actions}</div>}</div>;
}

export function StoreSummaryAmounts({locale,goods,shipping,benefit,discount,total,reserveBenefit=false,totalLabel}:{
 locale:Locale;goods:string;shipping:string;benefit?:string;discount?:string;
 total:string;reserveBenefit?:boolean;totalLabel:string;
}){
 const vi=locale==="vi";
 return <>
  <div className="store-summary-lines">
   <MoneyLine label={vi?"Tiền hàng":"Items subtotal"} value={goods}/>
   <MoneyLine label={vi?"Phí giao":"Delivery"} value={shipping}/>
   {(benefit||reserveBenefit)&&<div className="store-summary-benefit" data-active={!!benefit} aria-hidden={!benefit}>
    <MoneyLine label={vi?"CSA thanh toán":"Covered by CSA"} value={benefit||"—"}/>
   </div>}
   {discount&&<div className="store-summary-discount">
    <MoneyLine label={vi?"Giảm giá":"Discount"} value={discount}/>
   </div>}
  </div>
  <div className="store-summary-total"><MoneyLine label={totalLabel} value={total} large/></div>
 </>;
}
