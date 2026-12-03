import {NextResponse} from "next/server";
import {readStoreCommerceVersion,STORE_COMMERCE_HEADER} from "@/store/store-contract";
import {fetchStoreProduct,StoreConfigurationError,StoreUpstreamError} from "@/store/store-service";
import {parseStoreDetailRequest} from "../../validation";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store",Vary:STORE_COMMERCE_HEADER};

export async function GET(request:Request,{params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 const version=readStoreCommerceVersion(request.headers.get(STORE_COMMERCE_HEADER));
 const parsed=parseStoreDetailRequest(new URL(request.url).searchParams,slug);
 if(!parsed||version===null)return NextResponse.json({error:"invalid_request"},{status:400,headers});
 try{
  return NextResponse.json(await fetchStoreProduct(slug,parsed.locale,{bypassCache:parsed.bypassCache,...(version===2?{version}:{})}),{headers});
 }catch(error){
  if(error instanceof StoreConfigurationError)return NextResponse.json({error:"api_not_configured"},{status:503,headers});
  if(error instanceof StoreUpstreamError&&error.status===404)return NextResponse.json({error:"not_found"},{status:404,headers});
  return NextResponse.json({error:"upstream_unavailable"},{status:502,headers});
 }
}
