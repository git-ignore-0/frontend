import { parseRetryCacheBypass } from "@/lib/public-request";
import { invalidRequest, storiesResponse } from "./responses";
import { parseBoundedInteger, parseTestimonialFilter, parseTestimonialLocale } from "./validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const locale = parseTestimonialLocale(params);
  const type = parseTestimonialFilter(params);
  const page = parseBoundedInteger(params, "page", 1, 10_000);
  const pageSize = parseBoundedInteger(params, "page_size", 12, 50);
  const bypassCache = parseRetryCacheBypass(params);
  if (!locale || !type || !page || !pageSize || bypassCache === null) return invalidRequest();
  return storiesResponse("list", { locale, type, page, pageSize, bypassCache });
}
