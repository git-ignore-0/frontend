import type {ReactNode,Ref} from "react";
import {Icon,MoneyLine} from "@/components/UI";
import {formatVietnamPhone} from "@/lib/phone-number";
import type {Locale} from "@/types";

export function StoreSection({title,children,className="",as:Tag="section"}:{title:string;children:ReactNode;className?:string;as?:"section"|"aside"}){
 return <Tag className={`store-panel ${className}`}><h2 className="store-panel-title">{title}</h2>{children}</Tag>;
}

export type StorePageNavigation=
 | {href:string;label:string;onClick?:never}
 | {onClick:()=>void;label:string;href?:never};

export function StorePageHeading({title,locale,children,titleAction,parent,headingRef}:{
 title:string;locale:Locale;children?:ReactNode;titleAction?:ReactNode;parent?:StorePageNavigation;headingRef?:Ref<HTMLHeadingElement>;
}){
 const destination:StorePageNavigation=parent??{href:`/store/${locale}`,label:locale==="vi"?"Cửa hàng":"Store"};
 const parentLabel=<><span className="store-page-parent-back"><Icon name="back" size={16}/></span>{destination.label}</>;
 const heading=<h1 ref={headingRef} tabIndex={headingRef?-1:undefined}>{title}</h1>;
 return <>
  <nav className="breadcrumbs store-page-breadcrumb" aria-label={locale==="vi"?"Đường dẫn điều hướng":"Breadcrumb"}>
   {destination.onClick
    ?<button className="store-page-parent" type="button" onClick={destination.onClick}>{parentLabel}</button>
    :<a className="store-page-parent" href={destination.href}>{parentLabel}</a>}
   <span className="store-page-breadcrumb-current" aria-current="page"><Icon name="chev" size={13}/><span>{title}</span></span>
  </nav>
  <div className="store-page-heading">
   {titleAction?<div className="store-page-title">{heading}{titleAction}</div>:heading}{children}
  </div>
 </>;
}

export function StoreProductRow({name,image,meta,amount,actions,children}:{name:string;image:ReactNode;meta:ReactNode;amount:string;actions?:ReactNode;children?:ReactNode}){
 return <div className="store-product-row"><span className="store-product-image">{image}</span><div className="store-product-description"><strong>{name}</strong><div className="store-product-meta">{meta}</div></div><div className="store-product-purchase"><strong className="price store-product-amount">{amount}</strong>{actions&&<div className="store-product-actions">{actions}</div>}</div>{children&&<div className="store-product-options">{children}</div>}</div>;
}

export function StoreRecipientSummary({name,phone,address,actions}:{name:string;phone:string;address:string;actions?:ReactNode}){
 return <div className="store-recipient-summary"><div className="store-recipient-contact"><strong>{name}</strong><span>{formatVietnamPhone(phone)}</span></div><p className="store-recipient-location"><Icon name="pin" size={16}/><span>{address}</span></p>{actions&&<div className="store-address-actions">{actions}</div>}</div>;
}

export function StoreSummaryAmounts({locale,goods,shipping,benefit,total,reserveBenefit=false,discounts,voucher,cashSubtotal,totalLabel,children}:{locale:Locale;goods:string;shipping:string;benefit?:string;total:string;reserveBenefit?:boolean;discounts?:ReactNode;voucher?:{code:string;discount:string};cashSubtotal?:string;totalLabel?:string;children?:ReactNode}){
 return <><div className="store-summary-lines"><MoneyLine label={locale==="vi"?"Tiền hàng":"Items subtotal"} value={goods}/><MoneyLine label={locale==="vi"?"Phí giao":"Delivery"} value={shipping}/>{(benefit||reserveBenefit)&&<div className="store-summary-benefit" data-active={!!benefit} aria-hidden={!benefit}><MoneyLine label={locale==="vi"?"CSA thanh toán":"Covered by CSA"} value={benefit||"—"}/></div>}{cashSubtotal!==undefined&&<MoneyLine label={locale==="vi"?"Tiền hàng cần trả":"Cash goods subtotal"} value={cashSubtotal}/>}{voucher&&<MoneyLine label={`Voucher · ${voucher.code}`} value={voucher.discount}/>}</div>{discounts}<div className="store-summary-total"><MoneyLine label={totalLabel??(locale==="vi"?"Tổng chuyển khoản":"Transfer total")} value={total} large/></div>{children}</>;
}
