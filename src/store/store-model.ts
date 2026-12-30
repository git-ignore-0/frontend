import {csaHundredths} from "../lib/csa-units.ts";
import {SITE_ORIGIN} from "@/config/site-brand";

import {isStoreSaleConfigurationFingerprint,type StoreCommerceVersion} from "./store-contract";
import {storePurchaseBounds,storeQuantityCap} from "./store-limits";
import {isStoreSaleMode,storePriceBasis} from "./store-quantity";

type StoreSaleDetails = {
 sale_mode:"unit"; min_order_quantity:1; price_basis_quantity:1; max_order_quantity:number;
} | {
 sale_mode:"weight"; min_order_quantity:number; price_basis_quantity:1000; max_order_quantity:number;
} | {
 sale_mode?:undefined; min_order_quantity?:undefined; price_basis_quantity?:undefined; max_order_quantity?:undefined;
};

export type StoreLocale="vi"|"en";
export type StoreImage={id:string;url:string;width:number;height:number;variants:Array<{url:string;width:number;height:number}>};
export type StoreCategory={id:string;parent_id:string|null;slug:string;sort_order:number;name:string;requested_locale:StoreLocale;content_locale:StoreLocale;is_fallback:boolean};
/** `tracker_farm_id`: the farm's Farm Tracker profile; none on list cards or when the Tracker does not list it. */
export type StoreSupplier={id:string;name:string;location?:string;tracker_farm_id?:string};
export type StoreCsaQuotaGroup={id:string;name:string;cost:number};
export type StoreProductCard=StoreSaleDetails&{id:string;slug:string;sku:string;name:string;alternate_name:string|null;subtitle:string;short_description:string;retail_price_vnd:number;available_quantity:number;unit_size:string;unit_label:string;sale_configuration_fingerprint?:string;category:{id:string;slug:string;name:string;root_slug?:string};primary_image:StoreImage|null;csa_quota_group:StoreCsaQuotaGroup|null;suppliers:StoreSupplier[];requested_locale:StoreLocale;content_locale:StoreLocale;available_locales:StoreLocale[];is_fallback:boolean};
export type StoreProductDetail=StoreProductCard&{description:string;description_document?:Record<string,unknown>|null;suppliers:Array<StoreSupplier&{location:string}>};
export type StorePage={data:StoreProductCard[];meta:{page:number;page_size:number;total:number}};

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG=/^[a-z0-9_-]+$/i;
function record(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==="object"&&!Array.isArray(value)}
function locale(value:unknown):value is StoreLocale{return value==="vi"||value==="en"}
function nonEmpty(value:unknown,max:number):value is string{return typeof value==="string"&&value.length>0&&value.length<=max}
function uuid(value:unknown):value is string{return typeof value==="string"&&UUID.test(value)}
function slug(value:unknown):value is string{return typeof value==="string"&&value.length<=180&&SLUG.test(value)}
function safeUrl(value:unknown):string|null{
 if(typeof value!=="string")return null;
 try{const url=new URL(value,SITE_ORIGIN);return url.protocol==="http:"||url.protocol==="https:"?url.toString():null}catch{return null}
}
function image(value:unknown):StoreImage|null{
 if(value===null)return null;
 if(!record(value)||!uuid(value.id)||!Number.isInteger(value.width)||Number(value.width)<=0||!Number.isInteger(value.height)||Number(value.height)<=0)return null;
 const url=safeUrl(value.url);if(!url||!Array.isArray(value.variants))return null;
 const variants=value.variants.map(item=>{
  if(!record(item)||!Number.isInteger(item.width)||Number(item.width)<=0||!Number.isInteger(item.height)||Number(item.height)<=0)return null;
  const src=safeUrl(item.url);return src?{url:src,width:Number(item.width),height:Number(item.height)}:null;
 });
 return variants.some(item=>item===null)?null:{id:value.id,url,width:Number(value.width),height:Number(value.height),variants:variants as StoreImage["variants"]};
}
function localeFields(value:Record<string,unknown>){
 if(!locale(value.requested_locale)||!locale(value.content_locale)||value.is_fallback!==(value.requested_locale!==value.content_locale))return null;
 return {requested_locale:value.requested_locale,content_locale:value.content_locale,is_fallback:value.is_fallback};
}
function parseCategory(value:unknown):StoreCategory|null{
 if(!record(value)||!uuid(value.id)||!(value.parent_id===null||uuid(value.parent_id))||!slug(value.slug)||!Number.isInteger(value.sort_order)||Number(value.sort_order)<0||!nonEmpty(value.name,200))return null;
 const localized=localeFields(value);return localized?{id:value.id,parent_id:value.parent_id as string|null,slug:value.slug,sort_order:Number(value.sort_order),name:value.name,...localized}:null;
}
function parseSupplier(value:unknown,detail:boolean):StoreSupplier|null{
 if(!record(value)||!uuid(value.id)||!nonEmpty(value.name,240)||detail&&!nonEmpty(value.location,240))return null;
 // Absent from products cached before the field existed.
 const tracker=value.tracker_farm_id??null;if(tracker!==null&&!uuid(tracker))return null;
 return {id:value.id,name:value.name,...(detail?{location:value.location as string}:{}),...(detail&&tracker!==null?{tracker_farm_id:tracker}:{})};
}
function validQuotaCost(value:unknown){try{return csaHundredths(value)>0}catch{return false}}
function parseCsaQuotaGroup(value:unknown):StoreCsaQuotaGroup|null{
 if(!record(value)||!uuid(value.id)||!nonEmpty(value.name,200)||!validQuotaCost(value.cost))return null;
 return {id:value.id,name:value.name,cost:Number(value.cost)};
}
function productDescriptionDocument(value:unknown):Record<string,unknown>|null{
 if(value===undefined||value===null)return null;
 if(!record(value)||value.type!=="doc"||value.content!==undefined&&!Array.isArray(value.content))throw Error("Invalid product description");
 const stack:{node:unknown;depth:number}[]=[{node:value,depth:0}];let count=0,characters=0;
 while(stack.length){
  const {node,depth}=stack.pop()!;
  if(++count>2000||depth>30||!record(node)||typeof node.type!=="string"||!["doc","paragraph","heading","bulletList","orderedList","listItem","text","hardBreak"].includes(node.type))throw Error("Invalid product description");
  if(node.attrs!==undefined&&!record(node.attrs))throw Error("Invalid product description");
  if(node.type==="text"){
   if(typeof node.text!=="string")throw Error("Invalid product description");
   characters+=node.text.length;
  }
  if(node.marks!==undefined){
   if(!Array.isArray(node.marks)||node.marks.some(mark=>!record(mark)||!["bold","italic","link"].includes(String(mark.type))||mark.attrs!==undefined&&!record(mark.attrs)))throw Error("Invalid product description");
  }
  if(node.content!==undefined){
   if(!Array.isArray(node.content))throw Error("Invalid product description");
   if(node.type==="doc"||node.type==="listItem"||node.type==="bulletList"||node.type==="orderedList")characters+=Math.max(0,node.content.length-1);
   node.content.forEach(child=>stack.push({node:child,depth:depth+1}));
  }
  if(node.type==="hardBreak")characters++;
  if(characters>10000)throw Error("Invalid product description");
 }
 return value;
}

function parseSaleDetails(value:Record<string,unknown>,version:StoreCommerceVersion):StoreSaleDetails|null{
 const {sale_mode, min_order_quantity, price_basis_quantity, max_order_quantity}=value;
 if(version===1)return sale_mode===undefined&&min_order_quantity===undefined&&price_basis_quantity===undefined&&max_order_quantity===undefined?{}:null;
 if(!isStoreSaleMode(sale_mode)||typeof min_order_quantity!=="number"||!Number.isSafeInteger(min_order_quantity)||
    min_order_quantity<1||min_order_quantity>storeQuantityCap(sale_mode)||price_basis_quantity!==storePriceBasis(sale_mode))return null;
 const {max}=storePurchaseBounds({sale_mode,min_order_quantity,available_quantity:Number(value.available_quantity)});
 if(max_order_quantity!==max)return null;
 if(sale_mode==="weight"){
  if(value.csa_quota_group!==null||value.unit_size!=="1.000")return null;
  return {sale_mode,min_order_quantity,price_basis_quantity:1000,max_order_quantity:max};
 }
 return min_order_quantity===1?{sale_mode,min_order_quantity,price_basis_quantity:1,max_order_quantity:max}:null;
}

function parseProduct(value:unknown,detail:boolean,version:StoreCommerceVersion,allowLegacySnapshot=false):StoreProductCard|StoreProductDetail|null{
 if(!record(value)||!uuid(value.id)||!slug(value.slug)||!nonEmpty(value.sku,80)||!nonEmpty(value.name,200)||!(value.alternate_name===null||nonEmpty(value.alternate_name,200))||typeof value.short_description!=="string"||value.short_description.length>800||!Number.isSafeInteger(value.retail_price_vnd)||Number(value.retail_price_vnd)<=0||!Number.isSafeInteger(value.available_quantity)||Number(value.available_quantity)<0||typeof value.unit_size!=="string"||!/^\d{1,7}\.\d{3}$/.test(value.unit_size)||!nonEmpty(value.unit_label,40)||!(value.csa_quota_group===null||record(value.csa_quota_group))||!Array.isArray(value.suppliers)||!Array.isArray(value.available_locales)||value.available_locales.some(item=>!locale(item))||detail&&typeof value.description!=="string")return null;
 const subtitle=value.subtitle===undefined?"":value.subtitle;
 if(typeof subtitle!=="string"||Array.from(subtitle).length>150)return null;
 const sale=parseSaleDetails(value,version);if(!sale)return null;
 const fingerprint=value.sale_configuration_fingerprint;
 if(fingerprint===undefined?version===2&&!allowLegacySnapshot:version!==2||!isStoreSaleConfigurationFingerprint(fingerprint))return null;
 const localized=localeFields(value);if(!localized||!record(value.category)||!uuid(value.category.id)||!slug(value.category.slug)||!nonEmpty(value.category.name,200)||!(value.category.root_slug===undefined||slug(value.category.root_slug)))return null;
 const primary=image(value.primary_image);if(value.primary_image!==null&&!primary)return null;
 const csaQuotaGroup=value.csa_quota_group===null?null:parseCsaQuotaGroup(value.csa_quota_group);if(value.csa_quota_group!==null&&!csaQuotaGroup)return null;
 const suppliers=value.suppliers.map(item=>parseSupplier(item,detail));if(suppliers.some(item=>item===null))return null;
 const base:StoreProductCard={...sale,...(typeof fingerprint==="string"?{sale_configuration_fingerprint:fingerprint}:{}),id:value.id,slug:value.slug,sku:value.sku,name:value.name,alternate_name:value.alternate_name as string|null,subtitle,short_description:value.short_description,retail_price_vnd:Number(value.retail_price_vnd),available_quantity:Number(value.available_quantity),unit_size:value.unit_size,unit_label:value.unit_label,category:{id:value.category.id,slug:value.category.slug,name:value.category.name,...(value.category.root_slug===undefined?{}:{root_slug:value.category.root_slug})},primary_image:primary,csa_quota_group:csaQuotaGroup,suppliers:suppliers as StoreSupplier[],available_locales:[...new Set(value.available_locales as StoreLocale[])],...localized};
 return detail?{...base,description:value.description as string,description_document:productDescriptionDocument(value.description_document),suppliers:suppliers as Array<StoreSupplier&{location:string}>}:base;
}

function uniqueRows(rows:readonly {id:string;slug:string}[],locale?:StoreLocale){
 return new Set(rows.map(row=>row.id.toLowerCase())).size===rows.length&&
   new Set(rows.map(row=>row.slug)).size===rows.length&&
   (!locale||rows.every(row=>"requested_locale" in row&&row.requested_locale===locale));
}
export function parseStoreCategories(payload:unknown,locale?:StoreLocale):StoreCategory[]{
 if(!record(payload)||!Array.isArray(payload.data))throw Error("Invalid Store categories envelope");
 const rows=payload.data.map(parseCategory);
 if(!rows.every(row=>row!==null)||!uniqueRows(rows,locale))throw Error("Invalid Store category");
 return rows;
}
type ExpectedStorePage={page:number;pageSize:number;locale:StoreLocale};
export function parseStorePage(payload:unknown,expected?:ExpectedStorePage,version:StoreCommerceVersion=1):StorePage{
 if(!record(payload)||!Array.isArray(payload.data)||!record(payload.meta))throw Error("Invalid Store page envelope");
 const {page,page_size,total}=payload.meta;
 if(typeof page!=="number"||!Number.isSafeInteger(page)||page<1||
    typeof page_size!=="number"||!Number.isSafeInteger(page_size)||page_size<1||page_size>48||
    typeof total!=="number"||!Number.isSafeInteger(total)||total<0||payload.data.length>page_size||
    (expected&&(expected.page!==page||expected.pageSize!==page_size)))throw Error("Invalid Store page metadata");
 const rows=payload.data.map(item=>parseProduct(item,false,version));
 if(!rows.every(row=>row!==null)||!uniqueRows(rows,expected?.locale))throw Error("Invalid Store product");
 return {data:rows,meta:{page,page_size,total}};
}
export function parseStoreProductDetail(payload:unknown,expected?:{slug?:string;locale:StoreLocale},version:StoreCommerceVersion=1):StoreProductDetail{
 if(!record(payload))throw Error("Invalid Store detail envelope");
 const row=parseProduct(payload.data,true,version);
 if(!row||(expected&&(row.requested_locale!==expected.locale||(expected.slug!==undefined&&row.slug!==expected.slug))))
   throw Error("Invalid Store product detail");
 return row as StoreProductDetail;
}

export function parseStoredStoreProduct(value:unknown){
 if(!record(value))return null;
 const product=parseProduct(value,false,value.sale_mode===undefined?1:2,true);
 if(!product)return null;
 return slug(value.catalogSlug)?{...product,catalogSlug:value.catalogSlug}:product;
}
