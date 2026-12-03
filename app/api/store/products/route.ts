import {NextResponse} from "next/server";
import {readStoreCommerceVersion,STORE_COMMERCE_HEADER} from "@/store/store-contract";
import {fetchStoreProducts,StoreConfigurationError} from "@/store/store-service";
import {parseStoreListRequest} from "../validation";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store",Vary:STORE_COMMERCE_HEADER};

export async function GET(request:Request){
 const version=readStoreCommerceVersion(request.headers.get(STORE_COMMERCE_HEADER));
 if(version===null)return NextResponse.json({error:"invalid_request"},{status:400,headers});
 const parsed=parseStoreListRequest(new URL(request.url).searchParams,version);
 if(!parsed)return NextResponse.json({error:"invalid_request"},{status:400,headers});
 try{
  return NextResponse.json(await fetchStoreProducts(parsed.query,{bypassCache:parsed.bypassCache,...(version===2?{version}:{})}),{headers});
 }catch(error){
  const unavailable=error instanceof StoreConfigurationError;
  return NextResponse.json({error:unavailable?"api_not_configured":"upstream_unavailable"},{status:unavailable?503:502,headers});
 }
}
