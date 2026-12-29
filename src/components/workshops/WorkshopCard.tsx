import type { Locale } from "@/types";
import type { PublicWorkshop } from "@/types/workshop";
import { formatWorkshopDate } from "@/lib/workshop-date";
import { WORKSHOP_COPY } from "@/data/workshop-copy";
import { workshopDetailHref } from "@/lib/site-links";
/** The card of the Home preview. The Workshop page draws its own, from `src/ui`. */
export function WorkshopCard({ item, locale }: { item: PublicWorkshop; locale: Locale }) {
  const c = WORKSHOP_COPY[locale];
  const date = formatWorkshopDate(item);
  const href = workshopDetailHref(locale, item.slug);
  return (
    <article className="home-workshop-card">
      <time className="home-workshop-date-tile" dateTime={item.start_at} aria-label={date.label}>
        <span className="home-workshop-date-day">{date.day}</span>
        <span>{date.month}</span>
      </time>
      <div className="home-workshop-card-copy">
        <div className="home-workshop-meta">
          <span className="home-workshop-status">{c.status[item.status]}</span>
          <time dateTime={item.start_at}>{date.label}</time>
        </div>
        <h3>
          <a href={href}>{item.title}</a>
        </h3>
        <p>{item.summary}</p>
        {item.is_fallback && <p className="home-fallback-note">{c.fallback}</p>}
        <a className="home-workshop-detail" href={href}>
          {c.details} <span aria-hidden="true">→</span>
        </a>
      </div>
    </article>
  );
}
