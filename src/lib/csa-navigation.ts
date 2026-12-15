import type {Locale} from "@/types";
import type {CsaSelection} from "../screens/account-csa/csa-selection-model";

export type CsaLandingSection="packages";

export function csaLandingHref(locale:Locale,section?:CsaLandingSection):string{
  return `/csa/${locale}${section==="packages"?"#csa-packages":""}`;
}

type CsaPurchaseQuery=string|URLSearchParams|Record<string,string|string[]|undefined>;
export type CsaPurchaseContext={packageId:string|null;page:number;selection:CsaSelection|null;invalid:boolean;resumeId:string|null;proceed:boolean};
const uuid=(value:string|null):value is string=>value!==null&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
/** Only an option with no current payment plans may use this explicit public value. */
export const CSA_NULL_PAYMENT_PLAN="none";

/** Public identifiers are navigation hints; the catalog must validate their relationship. */
export function parseCsaPurchaseQuery(input:CsaPurchaseQuery):CsaPurchaseContext{
  const invalid:CsaPurchaseContext={packageId:null,page:1,selection:null,invalid:true,resumeId:null,proceed:false};
  if(typeof input==="string"&&/%(?![0-9a-f]{2})/i.test(input))return invalid;
  const query=typeof input==="string"?new URLSearchParams(input):input instanceof URLSearchParams?input:new URLSearchParams();
  if(typeof input!=="string"&&!(input instanceof URLSearchParams)){
    for(const [key,value] of Object.entries(input)){
      if(Array.isArray(value))return invalid;
      if(value!==undefined)query.append(key,value);
    }
  }
  const allowed=["package","page","option","plan","resume","continue"];
  for(const key of query.keys())if(!allowed.includes(key)||query.getAll(key).length!==1)return invalid;
  const packageId=query.get("package"),page=query.get("page"),optionId=query.get("option"),planId=query.get("plan"),resumeId=query.get("resume"),proceed=query.get("continue");
  if(packageId!==null&&!uuid(packageId)||page!==null&&(!/^[1-9]\d{0,4}$/.test(page)||Number(page)>1000)||resumeId!==null&&!uuid(resumeId))return invalid;
  const exact=optionId!==null||planId!==null;
  if(exact&&(!uuid(packageId)||!uuid(optionId)||planId!==CSA_NULL_PAYMENT_PLAN&&!uuid(planId)))return invalid;
  if(proceed!==null&&(proceed!=="1"||!exact||resumeId!==null))return invalid;
  return {
    packageId:packageId?.toLowerCase()??null,
    page:page===null?1:Number(page),
    selection:exact?{packageId:packageId!.toLowerCase(),priceOptionId:optionId!.toLowerCase(),paymentPlanId:planId===CSA_NULL_PAYMENT_PLAN?null:planId!.toLowerCase()}:null,
    invalid:false,resumeId,proceed:proceed==="1"
  };
}

export function csaPurchaseHref(locale:Locale,packageId?:string|null,page?:number,selection?:CsaSelection|null):string{
  const base=`/csa/purchase/${locale}`,value=packageId?.trim();
  if(!value&&!selection)return base;
  if(!value||selection&&selection.packageId!==value)throw Error("invalid_csa_selection");
  const query=new URLSearchParams({package:value});
  if(page!==undefined)query.set("page",String(page));
  if(selection){query.set("option",selection.priceOptionId);query.set("plan",selection.paymentPlanId===null?CSA_NULL_PAYMENT_PLAN:selection.paymentPlanId);}
  if(parseCsaPurchaseQuery(query).invalid)throw Error("invalid_csa_selection");
  return `${base}?${query}`;
}

/** An explicit auth entry may resume review; normal selection/locale links only restore choices. */
export function csaPurchaseAuthHref(locale:Locale,selection:CsaSelection,page?:number):string{
  return `${csaPurchaseHref(locale,selection.packageId,page,selection)}&continue=1`;
}

export function csaTrackerHref(locale:Locale):string{
  return `/csa/track/${locale}`;
}

export function csaAccountHref(locale:Locale):string{
  return `/account/${locale}?tab=csa`;
}

export function csaRoundHref(id:string,locale:Locale):string{return `/account/csa-rounds/${encodeURIComponent(id)}/${locale}`;}

export function csaRequestHref(requestCode:string,locale:Locale):string{return `/account/csa-requests/${encodeURIComponent(requestCode)}/${locale}`;}
