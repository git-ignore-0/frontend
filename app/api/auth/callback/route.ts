import { NextRequest, NextResponse } from "next/server";
import { publicSiteOrigin } from "@/auth/server/config";
import { exchangeCode } from "@/auth/server/oauth";
import { consumeOAuthFlow, startSession } from "@/auth/server/session";
import { REFERRAL_COOKIE, INVITE_BANNER_COOKIE } from "@/account/referral-presentation";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const flow = await consumeOAuthFlow();
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const error = request.nextUrl.searchParams.get("error");
  if (!flow || !code || state !== flow.state || error) {
    return NextResponse.redirect(`${publicSiteOrigin()}/${flow?.locale ?? "en"}?auth=oauth`);
  }
  try {
    await startSession(await exchangeCode(code, flow.verifier));
    const response = NextResponse.redirect(`${publicSiteOrigin()}${flow.returnTo}`);
    if (flow.referralCode && request.cookies.get(REFERRAL_COOKIE)?.value === flow.referralCode) {
      response.cookies.delete(REFERRAL_COOKIE);
      response.cookies.delete(INVITE_BANNER_COOKIE);
    }
    return response;
  } catch {
    return NextResponse.redirect(`${publicSiteOrigin()}/${flow.locale}?auth=oauth`);
  }
}
