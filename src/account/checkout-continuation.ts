import {isStoreDeliveryDate} from "../store/store-delivery.ts";
import {STORE_MAX_ORDER_LINES} from "../store/store-limits.ts";
import {parseCsaPurchaseQuery} from "../lib/csa-navigation.ts";
import type {CsaSelection} from "../screens/account-csa/csa-selection-model";
import type {BuyAgainSession} from "../store/buy-again-session";

type StorageAccess=Pick<Storage,"getItem"|"setItem"|"removeItem">;
export type StoreContinuationDraft={kind:"store";mode:"cart"|"buy-again";buyAgainSessionId:string|null;buyAgainOrderId?:string;deliveryDate:string;quota:Record<string,boolean>;voucher:string};
export type CsaContinuationDraft={kind:"csa";selection:CsaSelection;voucher:string;stage:"account"};
export type CheckoutDraft=StoreContinuationDraft|CsaContinuationDraft;
export type CheckoutContinuation={version:1;id:string;owner:string;createdAt:number;returnTo:string;draft:CheckoutDraft};
export const CHECKOUT_CONTINUATION_KEY="nfv_checkout_continuation_v1";
export const CHECKOUT_CONTINUATION_TTL=30*60*1000;
const uuid=(value:unknown):value is string=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const keys=(value:Record<string,unknown>,allowed:string[])=>Object.keys(value).every(key=>allowed.includes(key));
const voucher=(value:unknown):value is string=>typeof value==="string"&&value.length<=64&&!/[\u0000-\u001f\u007f]/.test(value);

/** A checkout destination is narrower than a general same-origin auth return URL. */
export function checkoutDestination(value:string):string|null{
 if(value.length>600||!/^\/(store\/checkout|csa\/purchase)\/(vi|en)(?:\?|$)/.test(value))return null;
 try{
  if(/[\\\u0000-\u0020\u007f]/.test(decodeURIComponent(value)))return null;
  const url=new URL(value,"https://checkout.invalid");
  const match=/^\/(store\/checkout|csa\/purchase)\/(vi|en)$/.exec(url.pathname);
  if(url.origin!=="https://checkout.invalid"||!match||url.hash)return null;
  const allowed=match[1]==="store/checkout"?["source","resume"]:["package","page","option","plan","resume","continue"];
  for(const key of url.searchParams.keys())if(!allowed.includes(key)||url.searchParams.getAll(key).length!==1)return null;
  const source=url.searchParams.get("source"),resume=url.searchParams.get("resume");
  if(source!==null&&source!=="buy-again"||resume!==null&&!uuid(resume))return null;
  if(match[1]==="csa/purchase"&&parseCsaPurchaseQuery(url.searchParams).invalid)return null;
  const query=url.searchParams.toString();
  return url.pathname+(query?`?${query}`:"");
 }catch{return null;}
}

export function checkoutHasResume(href:string):boolean{
 try{return new URL(href,"https://checkout.invalid").searchParams.has("resume");}catch{return false;}
}
export function checkoutRequiresMember(status:string,href:string,memberPage=false):boolean{
 return status==="expired"||status==="guest"&&(checkoutHasResume(href)||memberPage);
}
/** Remove obsolete intent parameters without accepting a new return destination. */
export function checkoutRestartHref(href:string):string|null{
 if(!/^\/(store\/checkout|csa\/purchase)\/(vi|en)(?:\?|$)/.test(href))return null;
 const url=new URL(href,"https://checkout.invalid");url.searchParams.delete("resume");
 return checkoutDestination(url.pathname+url.search)??checkoutDestination(url.pathname);
}
export function clearCheckoutResume(browser:{location:{pathname:string;search:string};history:{state:unknown;replaceState:(state:unknown,unused:string,href:string)=>void}}):void{
 const href=checkoutRestartHref(browser.location.pathname+browser.location.search);
 if(href)browser.history.replaceState(browser.history.state,"",href);
}

function continuationLocale(value:CheckoutContinuation,locale:string):CheckoutContinuation|null{
 if(locale!=="vi"&&locale!=="en")return null;
 const url=new URL(value.returnTo,"https://checkout.invalid");url.pathname=url.pathname.replace(/\/(vi|en)$/,`/${locale}`);
 const returnTo=checkoutDestination(url.pathname+url.search);
 return returnTo?{...value,returnTo}:null;
}

function validDraft(value:unknown):value is CheckoutDraft{
 if(!record(value)||!voucher(value.voucher))return false;
 if(value.kind==="csa")return keys(value,["kind","selection","voucher","stage"])&&value.stage==="account"&&record(value.selection)&&keys(value.selection,["packageId","priceOptionId","paymentPlanId"])&&uuid(value.selection.packageId)&&uuid(value.selection.priceOptionId)&&(value.selection.paymentPlanId===null||uuid(value.selection.paymentPlanId));
 return value.kind==="store"&&keys(value,["kind","mode","buyAgainSessionId","buyAgainOrderId","deliveryDate","quota","voucher"])&&(value.mode==="cart"&&value.buyAgainSessionId===null&&value.buyAgainOrderId===undefined||value.mode==="buy-again"&&uuid(value.buyAgainSessionId)&&(value.buyAgainOrderId===undefined||uuid(value.buyAgainOrderId)))&&(value.deliveryDate===""||isStoreDeliveryDate(value.deliveryDate))&&record(value.quota)&&Object.keys(value.quota).length<=STORE_MAX_ORDER_LINES&&Object.entries(value.quota).every(([id,enabled])=>uuid(id)&&typeof enabled==="boolean");
}

function parseContinuation(value:unknown,now:number):CheckoutContinuation|null{
 if(!record(value)||!keys(value,["version","id","owner","createdAt","returnTo","draft"])||value.version!==1||!uuid(value.id)||!uuid(value.owner)||!Number.isSafeInteger(value.createdAt)||Number(value.createdAt)>now||now-Number(value.createdAt)>=CHECKOUT_CONTINUATION_TTL||!validDraft(value.draft)||typeof value.returnTo!=="string")return null;
 const destination=checkoutDestination(value.returnTo);
 if(!destination||destination!==value.returnTo)return null;
 const url=new URL(destination,"https://checkout.invalid");
 if(url.searchParams.has("resume")||!url.pathname.startsWith(value.draft.kind==="store"?"/store/checkout/":"/csa/purchase/"))return null;
 if(value.draft.kind==="store"&&(url.searchParams.get("source")==="buy-again")!==(value.draft.mode==="buy-again"))return null;
 if(value.draft.kind==="csa"){
  const context=parseCsaPurchaseQuery(url.searchParams),selection=value.draft.selection;
  if(context.invalid||context.proceed||context.packageId!==null&&context.packageId!==selection.packageId||context.selection&&(context.selection.priceOptionId!==selection.priceOptionId||context.selection.paymentPlanId!==selection.paymentPlanId))return null;
 }
 return value as CheckoutContinuation;
}

/** Call only after authentication confirms the owner; checking/error never adopts a draft. */
export function readCheckoutContinuation(storage:StorageAccess,owner:string,now=Date.now()):CheckoutContinuation|null{
 const raw=storage.getItem(CHECKOUT_CONTINUATION_KEY);
 if(raw===null)return null;
 let value:CheckoutContinuation|null=null;
 try{if(raw.length<=16000)value=parseContinuation(JSON.parse(raw),now);}catch{/* Malformed drafts cannot become navigation intents. */}
 if(!value){storage.removeItem(CHECKOUT_CONTINUATION_KEY);return null;}
 return value.owner===owner?value:null;
}

export function saveCheckoutContinuation(storage:StorageAccess,input:Pick<CheckoutContinuation,"owner"|"returnTo"|"draft">,id:string,now=Date.now()):CheckoutContinuation{
 const destination=checkoutDestination(input.returnTo);
 const value=parseContinuation({...input,returnTo:destination,version:1,id,createdAt:now},now);
 if(!value)throw Error("invalid_checkout_continuation");
 storage.setItem(CHECKOUT_CONTINUATION_KEY,JSON.stringify(value));
 return value;
}

export function checkoutAddressHref(value:CheckoutContinuation):string{
 const locale=new URL(value.returnTo,"https://checkout.invalid").pathname.split("/").at(-1);
 return `/account/${locale}?${new URLSearchParams({tab:"address",checkout:value.id})}`;
}
export function checkoutResumeHref(value:CheckoutContinuation):string{
 const url=new URL(value.returnTo,"https://checkout.invalid");url.searchParams.set("resume",value.id);
 return url.pathname+url.search;
}
export function accountCheckoutReturnTo(locale:string,search:string):string|null{
 const query=new URLSearchParams(search);
 if(!/^(vi|en)$/.test(locale)||[...query.keys()].some(key=>key!=="tab"&&key!=="checkout")||query.getAll("tab").length!==1||query.get("tab")!=="address"||query.getAll("checkout").length!==1||!uuid(query.get("checkout")))return null;
 return `/account/${locale}?${query}`;
}
export function clearAccountCheckout(browser:{location:{pathname:string;search:string};history:{state:unknown;replaceState:(state:unknown,unused:string,href:string)=>void}}):void{
 if(!/^\/account\/(vi|en)$/.test(browser.location.pathname))return;
 const query=new URLSearchParams(browser.location.search);query.delete("checkout");
 browser.history.replaceState(browser.history.state,"",browser.location.pathname+(query.size?`?${query}`:""));
}
export function accountCheckoutContinuation(storage:StorageAccess,owner:string,locale:string,search:string):CheckoutContinuation|null{
 if(!accountCheckoutReturnTo(locale,search))return null;
 const query=new URLSearchParams(search);
 const value=readCheckoutContinuation(storage,owner);
 return value&&value.id===query.get("checkout")?continuationLocale(value,locale):null;
}
export function checkoutContinuationForRoute(storage:StorageAccess,owner:string,href:string):CheckoutContinuation|null{
 const destination=checkoutDestination(href);if(!destination)return null;
 const url=new URL(destination,"https://checkout.invalid"),id=url.searchParams.get("resume");url.searchParams.delete("resume");
 if(!id)return null;
 const value=readCheckoutContinuation(storage,owner);
 if(!value||id!==value.id)return null;
 const localized=continuationLocale(value,url.pathname.split("/").at(-1)??"");if(!localized)return null;
 const expected=new URL(localized.returnTo,"https://checkout.invalid");expected.searchParams.sort();url.searchParams.sort();
 return expected.pathname===url.pathname&&expected.search===url.search?localized:null;
}
/** Reconstruction is permitted only from an already owner/nonce/route-verified continuation. */
export function continuationBuyAgain(value:CheckoutContinuation,existing:BuyAgainSession|null):BuyAgainSession|null{
 const draft=value.draft;if(draft.kind!=="store"||draft.mode!=="buy-again"||!draft.buyAgainSessionId)return null;
 if(existing)return existing.owner===value.owner&&existing.sessionId===draft.buyAgainSessionId&&(!draft.buyAgainOrderId||existing.orderId===draft.buyAgainOrderId)?existing:null;
 return draft.buyAgainOrderId?{owner:value.owner,orderId:draft.buyAgainOrderId,sessionId:draft.buyAgainSessionId}:null;
}
/** Compare the intent ID before updating/removing; an old editor cannot overwrite a newer intent. */
export function updateCheckoutContinuation(storage:StorageAccess,expected:CheckoutContinuation,draft:CheckoutDraft,returnTo?:string):boolean{
 const current=readCheckoutContinuation(storage,expected.owner);
 if(current?.id!==expected.id)return false;
 const next=parseContinuation({...current,draft,...(returnTo?{returnTo:checkoutDestination(returnTo)}:{})},Date.now());if(!next)return false;
 storage.setItem(CHECKOUT_CONTINUATION_KEY,JSON.stringify(next));return true;
}
export function clearCheckoutContinuation(storage:StorageAccess,expected:CheckoutContinuation):void{
 if(readCheckoutContinuation(storage,expected.owner)?.id===expected.id)storage.removeItem(CHECKOUT_CONTINUATION_KEY);
}
