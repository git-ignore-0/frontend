import { parseRetryCacheBypass } from "@/lib/public-request";
import { STORY_ID } from "@/lib/testimonials";
import { invalidRequest, storiesResponse } from "../responses";
import { parseTestimonialLocale } from "../validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ uuid: string }> }) {
  const { uuid } = await params;
  const searchParams = new URL(request.url).searchParams;
  const locale = parseTestimonialLocale(searchParams);
  const bypassCache = parseRetryCacheBypass(searchParams);
  if (!locale || !STORY_ID.test(uuid) || bypassCache === null) return invalidRequest();
  return storiesResponse("detail", { locale, id: uuid, bypassCache });
}
