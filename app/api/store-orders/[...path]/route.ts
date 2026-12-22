import {readStoreCommerceVersion,storeCommerceHeaders,STORE_COMMERCE_HEADER,STORE_COMMERCE_VERSION,STORE_SALE_CONFIGURATION_HEADER,STORE_SALE_CONFIGURATION_VERSION} from "@/store/store-contract";
import {NextRequest,NextResponse} from "next/server";
import {storeLookupIdentityHeaders} from "@/store/store-proxy-identity";
import {storeOrderQueryAllowed,storeOrderTarget} from "@/store/order-bff";
import {authOrigin,publicSiteOrigin} from "@/auth/server/config";
import {AuthServiceUnavailableError,currentPublicSession,sessionTokensChanged} from "@/auth/server/oauth";
import {clearSession,publicSessionBinding,readSession,writeSession} from "@/auth/server/session";
import {GUEST_SESSION_BINDING,PUBLIC_SESSION_HEADER} from "@/auth/public-session-context";
import {readGuestOrders,STORE_GUEST_COOKIE,STORE_LOOKUP_COOKIE,guestOrderCookieName,guestOrderCookiePath,readGuestOrderToken,writeGuestOrderToken} from "@/store/store-order-session";
import {isStoreOrderShareToken} from "@/store/store-order-share-token";
import {readRetryAfterMs} from "@/lib/public-request";

export const runtime="nodejs";export const dynamic="force-dynamic";
// Three 8 MB pictures and the text fields.
const MAX_UPLOAD_BYTES=25*1024*1024;
const privateHeaders={"Cache-Control":"private, no-store",Pragma:"no-cache"};
function error(code:string,status:number){return NextResponse.json({error:code},{status,headers:privateHeaders})}
function cookieValue(request:NextRequest,name:string){const value=request.cookies.get(name)?.value;return value&&value.length<=4096?value:""}
function setCookies(headers:Headers){const getter=(headers as Headers&{getSetCookie?:()=>string[]}).getSetCookie;return typeof getter==="function"?getter.call(headers):(headers.get("set-cookie")?[headers.get("set-cookie") as string]:[])}
function rewriteLookupCookie(value:string){if(!value.trimStart().startsWith(`${STORE_LOOKUP_COOKIE}=`))return null;return /;\s*path=/i.test(value)?value.replace(/(;\s*path=)[^;]*/i,"$1/api/store-orders/lookup"):value+"; Path=/api/store-orders/lookup"}
async function handler(request:NextRequest,context:{params:Promise<{path:string[]}>}){
 const {path}=await context.params,method=request.method==="POST"?"POST":"GET",target=storeOrderTarget(path,method);
 if(!target)return error("not_found",404);
 const version=readStoreCommerceVersion(request.headers.get(STORE_COMMERCE_HEADER));
 if(version===null||(version===2&&!target.commerce)||(target.share&&version!==STORE_COMMERCE_VERSION))return error("invalid_request",400);
 const requestedSaleConfiguration=request.headers.get(STORE_SALE_CONFIGURATION_HEADER);
 if(requestedSaleConfiguration!==null&&(requestedSaleConfiguration!==String(STORE_SALE_CONFIGURATION_VERSION)||version!==2||!target.saleConfiguration))return error("invalid_request",400);
 const saleConfigurationVersion=requestedSaleConfiguration===null?undefined:STORE_SALE_CONFIGURATION_VERSION;
 const requestUrl=new URL(request.url);if(!storeOrderQueryAllowed(requestUrl,target.query))return error("not_found",404);
 if(method==="POST"&&(request.headers.get("origin")!==publicSiteOrigin()||request.headers.get("x-nfv-public-request")!=="1"))return error("invalid_origin",403);
 const orderId=path[0]==="orders"?path[1]:null,guestToken=orderId?(readGuestOrderToken(cookieValue(request,guestOrderCookieName(orderId)),orderId)||readGuestOrders(cookieValue(request,STORE_GUEST_COOKIE)).orders[orderId]||""):"";
 // An obsolete detail operation cannot tell which credential is current when its response arrives.
 // Scoped 401s reach the guarded client; the auth route owns shared cookie retirement.
 const scopedOrder=orderId!==null||(path[0]==="user-orders"&&path.length===3);
 // A matching sealed guest-order token is the authority for that order, even
 // when an unrelated (or expired) OAuth session cookie is also present.
 const useGuestAuthority=target.guestOrder&&!!orderId&&!!guestToken;
 let session=null;
 if(target.session!=="none"){
  const stored=await readSession();
  const binding=request.headers.get(PUBLIC_SESSION_HEADER);
  if(binding!==publicSessionBinding(stored))return !stored&&binding&&binding!==GUEST_SESSION_BINDING?error("session_expired",401):error("session_changed",409);
  if(!stored&&target.session==="required")return error("unauthorized",401);
  if(stored&&!useGuestAuthority)try{session=await currentPublicSession(stored);if(sessionTokensChanged(stored,session))await writeSession(session)}catch(reason){if(reason instanceof AuthServiceUnavailableError){if(reason.rotatedSession)await writeSession(reason.rotatedSession);return error("upstream_unavailable",502)}if(!scopedOrder)await clearSession(stored);return error("session_expired",401)}
 }
 let body:BodyInit|undefined;
 if(method==="POST"&&target.saleConfiguration){
  const raw=await request.text().catch(()=>null);
  try{
   const parsed=raw===null?null:JSON.parse(raw);
   if(!parsed||typeof parsed!=="object"||Array.isArray(parsed)||Object.hasOwn(parsed,"access_token"))return error("invalid_request",400);
  }catch{return error("invalid_request",400)}
  // Forward the original JSON so a fractional value cannot round to an integer in transit.
  body=raw??undefined;
 }else if(method==="POST"&&target.multipart){
  // formData() holds the whole body in memory, so the declared size is checked first.
  const length=Number(request.headers.get("content-length"));
  if(!(length>0&&length<=MAX_UPLOAD_BYTES))return error("payload_too_large",413);
  const form=await request.formData().catch(()=>null);
  if(!form)return error("invalid_request",400);
  body=form;
 }else if(method==="POST"){
  const parsed=await request.json().catch(()=>null);if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return error("invalid_request",400);
  if(target.share){
   if(Object.keys(parsed).length!==1||!Object.hasOwn(parsed,"share_token")||!isStoreOrderShareToken(parsed.share_token))return error("invalid_request",400);
   body=JSON.stringify({share_token:parsed.share_token});
  }else{
   const sanitized={...(parsed as Record<string,unknown>)};
   if(target.guestOrder)delete sanitized.access_token;
   body=JSON.stringify(useGuestAuthority?{...sanitized,access_token:guestToken}:sanitized);
  }
 }
 const clientIdentity=target.signedClientIdentity?storeLookupIdentityHeaders(request.headers):{};
 if(clientIdentity===null)return error("upstream_unavailable",503);
 const headers:Record<string,string>={...clientIdentity,...storeCommerceHeaders(version,saleConfigurationVersion),Accept:"application/json",...(session?{Authorization:`Bearer ${session.accessToken}`}:{})};
 // fetch writes the multipart boundary itself.
 if(method==="POST"&&!target.multipart)headers["Content-Type"]="application/json";
 if(useGuestAuthority&&method==="GET")headers["X-Store-Access-Token"]=guestToken;
 if(target.lookupCookie){
  const lookup=cookieValue(request,STORE_LOOKUP_COOKIE);if(lookup)headers.Cookie=`${STORE_LOOKUP_COOKIE}=${lookup}`;
 }
 let upstream:Response;try{
  const url=new URL(target.path,authOrigin());url.search=requestUrl.search;
  upstream=await fetch(url,{method,headers,body,cache:"no-store",redirect:target.share?"error":undefined,signal:AbortSignal.any([request.signal,AbortSignal.timeout(target.multipart?60_000:10_000)])});
 }catch(reason){const timeout=reason instanceof DOMException&&["AbortError","TimeoutError"].includes(reason.name);return error(timeout?"upstream_timeout":"upstream_unavailable",timeout?504:502)}
 if(target.share&&upstream.status>=300&&upstream.status<400)return error("upstream_unavailable",502);
 if(session&&upstream.status===401&&!scopedOrder)await clearSession(session);
 const responseHeaders=new Headers(privateHeaders);responseHeaders.set("Content-Type",upstream.headers.get("content-type")||"application/json");
 if(target.share){
  const retryAfter=upstream.headers.get("Retry-After");
  if(retryAfter!==null&&readRetryAfterMs(retryAfter)!==undefined)responseHeaders.set("Retry-After",retryAfter);
 }
 if(target.lookupCookie)for(const value of setCookies(upstream.headers)){const rewritten=rewriteLookupCookie(value);if(rewritten)responseHeaders.append("Set-Cookie",rewritten)}
 if(path[0]==="checkout"&&upstream.ok&&!session){
  const payload=await upstream.json().catch(()=>null) as {data?:Record<string,unknown>}|null,token=payload?.data?.guest_access_token,id=payload?.data?.id;
  if(typeof token!=="string"||typeof id!=="string")return error("invalid_response",502);
  delete payload?.data?.guest_access_token;
  const response=NextResponse.json(payload,{status:upstream.status,headers:responseHeaders});response.cookies.set(guestOrderCookieName(id),writeGuestOrderToken(id,token),{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:guestOrderCookiePath(id),maxAge:60*60*24*7});return response;
 }
 return new NextResponse(upstream.body,{status:upstream.status,headers:responseHeaders});
}
export const GET=handler;export const POST=handler;
export async function OPTIONS(_request:NextRequest,{params}:{params:Promise<{path:string[]}>}){
 const {path}=await params;
 if(path[0]==="share")return error("not_found",404);
 return new NextResponse(null,{status:204,headers:{Allow:"GET, HEAD, OPTIONS, POST"}});
}
