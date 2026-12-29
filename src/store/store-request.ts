import {PRICE_RANGE_MAX} from "@/lib/price-range";
import type {StoreLocale} from "./store-model";

export type StoreSort="name"|"price_asc"|"price_desc";
export type StoreQuery={locale:StoreLocale;search?:string;categoryId?:string;csaEligible?:boolean;priceMin?:number;priceMax?:number;sort:StoreSort;page:number;pageSize:number};
export const DEFAULT_STORE_PAGE_SIZE=24;
/** Ranges of the retired `?price=` bands, so shared links keep working. */
const LEGACY_PRICE_BANDS:Record<"low"|"mid"|"high",Pick<StoreQuery,"priceMin"|"priceMax">>={low:{priceMax:24999},mid:{priceMin:25000,priceMax:35000},high:{priceMin:35001}};
/** A whole VND amount up to `max`; undefined when absent, null when malformed. */
export function storePriceParam(params:URLSearchParams,key:string,max:number){
 const raw=params.get(key);if(raw===null)return undefined;if(!/^(?:0|[1-9]\d*)$/.test(raw))return null;const value=Number(raw);return Number.isSafeInteger(value)&&value<=max?value:null;
}
export function storeRetrySuffix(retry:number){return retry>0?`&retry=${retry}`:""}
export function storeQueryParams(query:StoreQuery){
 const params=new URLSearchParams({locale:query.locale});
 if(query.search)params.set("search",query.search);
 if(query.categoryId)params.set("category_id",query.categoryId);
 if(query.csaEligible!==undefined)params.set("csa_eligible",String(query.csaEligible));
 if(query.priceMin!==undefined)params.set("price_min",String(query.priceMin));
 if(query.priceMax!==undefined)params.set("price_max",String(query.priceMax));
 params.set("sort",query.sort);params.set("page",String(query.page));params.set("page_size",String(query.pageSize));return params;
}

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function storePublicSearchParams(query:StoreQuery){
 const params=new URLSearchParams();
 if(query.search)params.set("search",query.search);
 if(query.categoryId)params.set("category_id",query.categoryId);
 if(query.csaEligible)params.set("csa_eligible","true");
 // The ends of the price range are no bound at all.
 if(query.priceMin)params.set("price_min",String(query.priceMin));
 if(query.priceMax!==undefined&&query.priceMax<PRICE_RANGE_MAX)params.set("price_max",String(query.priceMax));
 if(query.sort!=="name")params.set("sort",query.sort);
 if(query.page!==1)params.set("page",String(query.page));
 return params;
}
function publicPriceBounds(params:URLSearchParams):Pick<StoreQuery,"priceMin"|"priceMax">{
 if(!params.has("price_min")&&!params.has("price_max")){
  const band=params.get("price");
  return band==="low"||band==="mid"||band==="high"?LEGACY_PRICE_BANDS[band]:{};
 }
 const min=storePriceParam(params,"price_min",PRICE_RANGE_MAX),max=storePriceParam(params,"price_max",PRICE_RANGE_MAX);
 if(min===null||max===null||min!==undefined&&max!==undefined&&min>max)return {};
 return {...(min?{priceMin:min}:{}),...(max!==undefined&&max<PRICE_RANGE_MAX?{priceMax:max}:{})};
}
export function parseStoreUrlState(params:URLSearchParams,locale:StoreLocale){
 const search=(params.get("search")??"").trim();
 const category=params.get("category_id")??"";
 const csa=params.get("csa_eligible");
 const sort=params.get("sort");
 const pageRaw=params.get("page");
 const page=pageRaw&&/^[1-9]\d*$/.test(pageRaw)&&Number(pageRaw)<=10_000?Number(pageRaw):1;
 const selectedSort:StoreSort=sort==="price_asc"||sort==="price_desc"?sort:"name";
 const query:StoreQuery={locale,sort:selectedSort,page,pageSize:DEFAULT_STORE_PAGE_SIZE,...publicPriceBounds(params)};
 if(search&&search.length<=100)query.search=search;
 if(UUID.test(category))query.categoryId=category;
 if(csa==="true")query.csaEligible=true;
 return {query,canonical:storePublicSearchParams(query)};
}
