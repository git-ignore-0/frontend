import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NFVApp } from "../../../NFVApp";
import { WorkshopDetail } from "@/screens/workshops/WorkshopDetail";
import { workshopPageMetadata } from "@/lib/public-metadata";
import { parseRetryCacheBypass } from "@/lib/public-request";
import { workshopJsonLd } from "@/lib/workshop-json-ld";
import { getPublicWorkshop } from "@/lib/workshop-server";
import type { Locale } from "@/types";

type RouteProps = {
  params: Promise<{ segment: string; locale: string }>;
  searchParams: Promise<{ retry?: string | string[] }>;
};

function validLocale(value: string): value is Locale {
  return value === "vi" || value === "en";
}

/** The workshop, read past the cache after a retry on the error page. */
async function loadWorkshop(slug: string, locale: Locale, { searchParams }: RouteProps) {
  const { retry } = await searchParams;
  const bypassCache =
    typeof retry === "string" && parseRetryCacheBypass(new URLSearchParams({ retry })) === true;
  return getPublicWorkshop(slug, locale, bypassCache);
}

export async function generateMetadata(props: RouteProps): Promise<Metadata> {
  const { segment, locale } = await props.params;
  if (!validLocale(locale)) return {};
  try {
    const workshop = await loadWorkshop(segment, locale, props);
    return workshop ? workshopPageMetadata(workshop, locale) : {};
  } catch {
    // The page fails the same way and shows `error.tsx`, which an error here would hide.
    return {};
  }
}

export default async function Page(props: RouteProps) {
  const { segment, locale } = await props.params;
  if (!validLocale(locale)) notFound();
  const workshop = await loadWorkshop(segment, locale, props);
  if (!workshop) notFound();
  return (
    <NFVApp initialPage="workshops" initialLocale={locale} childScreen="workshops">
      <WorkshopDetail workshop={workshop} locale={locale} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: workshopJsonLd(workshop) }}
      />
    </NFVApp>
  );
}
