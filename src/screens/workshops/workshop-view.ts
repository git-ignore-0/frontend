// Turns a workshop into the props of `src/ui/workshops`.
import { WORKSHOP_COPY } from "@/data/workshop-copy";
import { workshopRegistrationUrl } from "@/lib/public-workshop";
import { externalLinkLabel, workshopDetailHref } from "@/lib/site-links";
import { formatWorkshopDate } from "@/lib/workshop-date";
import type { Locale } from "@/types";
import type { PublicWorkshop, WorkshopStatus } from "@/types/workshop";
import type { WorkshopCardProps, WorkshopStatusView } from "@/ui/workshops/WorkshopCard";
import type { WorkshopDetailLayoutProps } from "@/ui/workshops/WorkshopDetailLayout";
import type { WorkshopFactsProps } from "@/ui/workshops/WorkshopFacts";

const TONES: Record<WorkshopStatus, WorkshopStatusView["tone"]> = {
  upcoming: "success",
  ongoing: "warning",
  completed: "neutral",
};

/** What the card and the page show alike; `lang` only for a workshop in the other language. */
function workshopTexts({ title, summary, status, content_locale }: PublicWorkshop, locale: Locale) {
  return {
    title,
    summary,
    status: { tone: TONES[status], label: WORKSHOP_COPY[locale].status[status] },
    lang: content_locale !== locale ? content_locale : undefined,
  };
}

export function workshopCard(workshop: PublicWorkshop, locale: Locale): WorkshopCardProps {
  const copy = WORKSHOP_COPY[locale];
  const { day, month, label } = formatWorkshopDate(workshop);
  const texts = workshopTexts(workshop, locale);
  return {
    ...texts,
    href: workshopDetailHref(locale, workshop.slug),
    note: texts.lang && copy.fallback,
    date: { dateTime: workshop.start_at, day, month: month && copy.month(Number(month)), label },
    openLabel: copy.details,
    openAriaLabel: `${copy.details}: ${workshop.title}`,
  };
}

export function workshopHeader(
  workshop: PublicWorkshop,
  locale: Locale,
): Omit<WorkshopDetailLayoutProps, "facts" | "children"> {
  const copy = WORKSHOP_COPY[locale];
  const texts = workshopTexts(workshop, locale);
  return {
    ...texts,
    back: { label: copy.back, href: `/workshops/${locale}` },
    notice: texts.lang && {
      text: copy.fallback,
      link: { label: copy.readOriginal, href: workshopDetailHref(texts.lang, workshop.slug) },
    },
  };
}

export function workshopRegister(
  workshop: PublicWorkshop,
  locale: Locale,
): WorkshopFactsProps["register"] {
  const href = workshopRegistrationUrl(workshop);
  const label = WORKSHOP_COPY[locale].register;
  return href ? { href, label, ariaLabel: externalLinkLabel(label, locale) } : undefined;
}
