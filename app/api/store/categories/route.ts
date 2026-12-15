import {NextResponse} from "next/server";
import {readStoreCommerceVersion,STORE_COMMERCE_HEADER} from "@/store/store-contract";
import {fetchStoreCategories,StoreConfigurationError} from "@/store/store-service";
import {parseStoreCategoryRequest} from "../validation";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store",Vary:STORE_COMMERCE_HEADER};

export async function GET(request:Request){
 const version=readStoreCommerceVersion(request.headers.get(STORE_COMMERCE_HEADER));
 const parsed=parseStoreCategoryRequest(new URL(request.url).searchParams);
 if(!parsed||version===null)return NextResponse.json({error:"invalid_request"},{status:400,headers});
 try{
  return NextResponse.json(await fetchStoreCategories({...parsed,...(version===2?{version}:{})}),{headers});
 }catch(error){
  const unavailable=error instanceof StoreConfigurationError;
  return NextResponse.json({error:unavailable?"api_not_configured":"upstream_unavailable"},{status:unavailable?503:502,headers});
 }
}
