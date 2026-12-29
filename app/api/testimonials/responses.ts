import { NextResponse } from "next/server";
import {
  fetchSiteStories,
  TestimonialsConfigurationError,
  TestimonialsUpstreamError,
} from "@/lib/testimonials-service";

const headers = { "Cache-Control": "no-store" };
const failure = (error: string, status: number) =>
  NextResponse.json({ error }, { status, headers });

export const invalidRequest = () => failure("invalid_request", 400);

/** What Core answers, or an error that says nothing about it. */
export async function storiesResponse(...request: Parameters<typeof fetchSiteStories>) {
  try {
    return NextResponse.json(await fetchSiteStories(...request), { headers });
  } catch (error) {
    if (error instanceof TestimonialsConfigurationError) return failure("api_not_configured", 503);
    if (error instanceof TestimonialsUpstreamError && error.status === 404)
      return failure("not_found", 404);
    return failure("upstream_unavailable", 502);
  }
}
