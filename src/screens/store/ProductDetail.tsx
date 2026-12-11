"use client";

import {StoreWeightInput} from "@/components/store/StoreWeightInput";
import {StoreProductDescription} from "@/components/store/StoreProductDescription";
import {useEffect,useRef,useState} from "react";
import {Button,Icon,Photo,Quantity} from "@/components/UI";
import {STORE_COPY} from "@/data/store-copy";
import {money} from "@/lib/format";
import {formatCsaQuotaBadge,formatStoreWeightInput,formatUnitSize,storeWeightAvailability,storeWeightQuantityError} from "@/store/store-format";
import type {StoreLocale,StoreProductDetail} from "@/store/store-model";
import {useNFV} from "@/state/NFVContext";
import {cartRequiresProductReselection} from "@/store/cart-checkout";
import {hasUnverifiedStoreSaleChange,isStorePurchaseQuantity,storeAdditionBounds,storePurchaseBounds,storePurchaseProduct} from "@/store/store-limits";

import {parseStoreWeightKg,storeLineSubtotalVnd} from "@/store/store-quantity";

const COPY={
 vi:{store:"Cửa hàng",info:"Thông tin sản phẩm",addCart:"Thêm vào giỏ hàng",fallback:"Nội dung đang hiển thị bằng ngôn ngữ có sẵn.",out:"Hết hàng",available:"Còn {count} phần"},
 en:{store:"Store",info:"Product information",addCart:"Add to cart",fallback:"This content is shown in its available language.",out:"Out of stock",available:"{count} available"},
};

export function ProductDetail({product,locale}:{product:StoreProductDetail;locale:StoreLocale}){
 const copy=COPY[locale],image=product.primary_image?.variants.find(variant=>variant.width>=800)?.url??product.primary_image?.url;
 const {addCart,cartHydrated,storeAvailability,recheckStoreProducts,ui,data}=useNFV();
 const publishedProduct=useRef<StoreProductDetail|null>(null);
 useEffect(()=>{
  if(!cartHydrated||publishedProduct.current===product)return;
  publishedProduct.current=product;
  recheckStoreProducts([product]);
 },[cartHydrated,product,recheckStoreProducts]);
 const verifiedStock=storeAvailability[product.id];
 const stock=verifiedStock===null?0:verifiedStock??product.available_quantity;
 const saleMode=product.sale_mode??"unit",byWeight=saleMode==="weight",storeCopy=STORE_COPY[locale];
 const cached=data.storeProducts[product.id];
 const purchaseProduct=storePurchaseProduct(product,cached,verifiedStock);
 const unavailable=verifiedStock===null||saleMode!==(purchaseProduct.sale_mode??"unit");
 const displayProduct=unavailable?product:purchaseProduct;
 const bounds=storePurchaseBounds(purchaseProduct,unavailable?null:stock),{max,min}=bounds;
 const inCart=ui.cart[product.id];
 const checkingSale=!!inCart&&hasUnverifiedStoreSaleChange(product,cached,verifiedStock);
 const addition=storeAdditionBounds(bounds,inCart?.saleMode==="weight"?inCart.quantity:0);
 const [quantity,setQuantity]=useState(1),[weightDraft,setWeightDraft]=useState<string|null>(null);
 const defaultWeight=addition.max>=addition.min?Math.min(min,addition.max):min;
 const weightText=weightDraft??formatStoreWeightInput(defaultWeight,locale);
 const grams=byWeight?parseStoreWeightKg(weightText,locale):null;
 const combinedValid=grams!==null&&isStorePurchaseQuantity(grams,addition);
 const exceedsStock=byWeight?!combinedValid:quantity>max;
 const modeConflict=cartRequiresProductReselection(inCart,saleMode);
 const unitPrice=displayProduct.retail_price_vnd;
 const availabilityId=`product-availability-${product.id}`;
 const stockMessage=modeConflict?storeCopy.saleModeChanged:unavailable?storeCopy.unavailable:byWeight?storeWeightAvailability(bounds,stock,locale):stock===0?copy.out:copy.available.replace("{count}",String(stock));
 const stockError=max===0||unavailable||modeConflict?"":!byWeight&&exceedsStock?storeCopy.reduceQuantity.replace("{count}",String(max)):
  byWeight&&weightDraft!==null?(grams===null?storeCopy.weightInvalid:storeWeightQuantityError(grams,addition,locale)):"";
 return <main className="main-content"><div className="container">
  <nav className="breadcrumbs" aria-label={copy.store}><a href={`/store/${locale}`}>{copy.store}</a><Icon name="chev" size={13}/><a href={`/store/${locale}?category_id=${product.category.id}`}>{product.category.name}</a><Icon name="chev" size={13}/><strong style={{color:"var(--ink)"}}>{product.name}</strong></nav>
  <div className="detail-layout"><div><div className="detail-photo"><Photo src={image??undefined} alt={product.name} locale={locale}/></div>{image&&<div className="detail-thumbs"><span className="detail-thumb"><Photo src={image} alt={product.name} locale={locale}/></span></div>}</div>
   <article className="detail-info">{product.csa_quota_group&&<span className="status">{formatCsaQuotaBadge(product.csa_quota_group,locale)}</span>}<h1>{product.name}</h1>
    {product.subtitle?.trim()&&<p className="detail-subtitle">{product.subtitle}</p>}
    <div className="detail-price-line"><div className="detail-price">{money(unitPrice)}</div><div className="detail-unit">/ {byWeight?"kg":<>{formatUnitSize(displayProduct.unit_size)} {displayProduct.unit_label}</>}</div></div>
    {product.short_description&&<p className="detail-desc">{product.short_description}</p>}
    {product.is_fallback&&<p className="store-locale-notice">{copy.fallback}</p>}
    <p id={availabilityId} className={stockError?"help-error":"sm muted"} role="status">{stockError||stockMessage}</p>
    <div className="detail-select">
     {byWeight?<div className="store-weight-purchase">
      <div className="buy-row">
       <StoreWeightInput id={`weight-${product.id}`} value={weightText} onChange={setWeightDraft}
        disabled={addition.max<addition.min} locale={locale} describedBy={availabilityId} invalid={exceedsStock||modeConflict}/>
       <Button disabled={!cartHydrated||checkingSale||exceedsStock||modeConflict} aria-describedby={availabilityId} onClick={()=>{if(grams!==null&&!checkingSale&&!exceedsStock&&!modeConflict)addCart(product,grams)}}><Icon name="bag" size={17}/> {copy.addCart}</Button>
      </div>
      <strong className="price">{grams!==null&&!exceedsStock&&!modeConflict?money(storeLineSubtotalVnd("weight",grams,purchaseProduct.retail_price_vnd)):"—"}</strong>
     </div>:<div className="buy-row"><Quantity count={quantity} max={max} disabled={max===0&&quantity===1} onMinus={()=>setQuantity(current=>Math.max(1,current-1))} onPlus={()=>setQuantity(current=>current<max?current+1:current)} id={product.name} describedBy={availabilityId} locale={locale}/><Button disabled={checkingSale||exceedsStock||modeConflict} aria-describedby={availabilityId} onClick={()=>addCart(product,quantity)}><Icon name="bag" size={17}/> {max>0?copy.addCart:stockMessage}</Button></div>}
    </div>
   </article>
  </div>
  <StoreProductDescription description={product.description} document={product.description_document} heading={copy.info}/>
 </div></main>;
}
