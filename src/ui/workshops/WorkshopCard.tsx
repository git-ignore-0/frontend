import { Button } from "@mantine/core";
import card from "../shared/Card.module.css";
import { StatusBadge } from "../shared/StatusBadge";
import text from "../shared/Text.module.css";
import type { NfvBadgeTone } from "../theme/components";
import classes from "./WorkshopCard.module.css";

export type WorkshopStatusView = { tone: NfvBadgeTone; label: string };

export type WorkshopCardProps = {
  href: string;
  title: string;
  summary: string;
  /** The language of the title and the summary, when it is not the page's. */
  lang?: string;
  note?: string;
  /** `day` and `month` are the tile, `label` the whole date. */
  date: { dateTime: string; day: string; month: string; label: string };
  status: WorkshopStatusView;
  openLabel: string;
  openAriaLabel: string;
};

/** One workshop of a `WorkshopSection`. */
export function WorkshopCard({
  href,
  title,
  summary,
  lang,
  note,
  date,
  status,
  openLabel,
  openAriaLabel,
}: WorkshopCardProps) {
  return (
    <article className={`${card.card} ${card.large} ${card.raised} ${classes.root}`}>
      <div className={classes.tile} aria-hidden="true">
        <span className={`${text.caption} ${text.muted}`}>{date.month}</span>
        <span className={`${text.title} ${classes.day}`}>{date.day}</span>
      </div>
      <div className={classes.copy}>
        <div className={classes.meta}>
          <StatusBadge tone={status.tone} compact className={classes.status}>
            {status.label}
          </StatusBadge>
          <time className={`${text.caption} ${text.muted}`} dateTime={date.dateTime}>
            {date.label}
          </time>
        </div>
        <h3 className={`${text.compactHeading} ${classes.title}`} lang={lang}>
          <a className={classes.link} href={href}>
            {title}
          </a>
        </h3>
        {summary && (
          <p className={classes.text} lang={lang}>
            {summary}
          </p>
        )}
        {note && <p className={`${text.caption} ${text.muted} ${classes.text}`}>{note}</p>}
      </div>
      <Button
        component="a"
        className={classes.open}
        size="compact"
        href={href}
        aria-label={openAriaLabel}
      >
        {openLabel}
      </Button>
    </article>
  );
}
