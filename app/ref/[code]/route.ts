import {NextRequest,NextResponse} from "next/server";
import {publicSiteOrigin} from "@/auth/server/config";
import {readSession} from "@/auth/server/session";
import {parseLocale} from "@/auth/server/validation";
import {REFERRAL_COOKIE,INVITE_BANNER_COOKIE,isReferralCode,normalizeReferralCode} from "@/account/referral-presentation";

export const runtime="nodejs";

export async function GET(request:NextRequest,{params}:{params:Promise<{code:string}>}){
  const locale=parseLocale(request.nextUrl.searchParams.get("locale"));
  const code=normalizeReferralCode((await params).code);
  const origin=publicSiteOrigin();
  const response=NextResponse.redirect(`${origin}/${locale}`);
  response.headers.set("Cache-Control","private, no-store");
  if(!isReferralCode(code))return response;

  const options={path:"/",sameSite:"lax",secure:origin.startsWith("https://")} as const;
  if(await readSession()){
    // Existing members can review the invitation in their account.
    response.cookies.set(INVITE_BANNER_COOKIE,code,options);
  }else{
    const maxAge=30*24*60*60;
    response.cookies.set(REFERRAL_COOKIE,code,{...options,httpOnly:true,maxAge});
    response.cookies.set(INVITE_BANNER_COOKIE,"guest",{...options,maxAge});
  }
  return response;
}
