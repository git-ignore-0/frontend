import type {ReactNode} from "react";
import {Icon} from "@/components/UI";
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
