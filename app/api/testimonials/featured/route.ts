import { parseRetryCacheBypass } from "@/lib/public-request";
import { invalidRequest, storiesResponse } from "../responses";
import { parseTestimonialLocale } from "../validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const locale = parseTestimonialLocale(params);
  const bypassCache = parseRetryCacheBypass(params);
  if (!locale || bypassCache === null) return invalidRequest();
  return storiesResponse("featured", { locale, bypassCache });
}
