import { Button } from "@mantine/core";
import type { ReactNode } from "react";
import { BackLink, type BackLinkProps } from "../shared/BackLink";
import { PageContainer } from "../shared/PageContainer";
import { StatusBadge } from "../shared/StatusBadge";
import text from "../shared/Text.module.css";
import type { WorkshopStatusView } from "./WorkshopCard";
import classes from "./WorkshopDetailLayout.module.css";

export type WorkshopDetailLayoutProps = {
  back: Pick<BackLinkProps, "label" | "href">;
  status: WorkshopStatusView;
  title: string;
  summary: string;
  /** The language of the workshop's own texts, when it is not the page's. */
  lang?: string;
  /** Says that the texts are in another language, with a link to that page. */
  notice?: { text: string; link: { label: string; href: string } };
  /** Beside the text, and above it when narrow. */
  facts: ReactNode;
  children: ReactNode;
};

/** The page of one workshop. */
export function WorkshopDetailLayout({
  back,
  status,
  title,
  summary,
  lang,
  notice,
  facts,
  children,
}: WorkshopDetailLayoutProps) {
  return (
    <PageContainer spacing="page">
      <div className={classes.page}>
        <div>
          <BackLink {...back} />
        </div>
        <header className={classes.header}>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          <h1 className={`${text.title} ${classes.title}`} lang={lang}>
            {title}
          </h1>
          {summary && (
            <p className={`${text.body} ${text.muted} ${classes.summary}`} lang={lang}>
              {summary}
            </p>
          )}
        </header>
        {notice && (
          <div className={classes.notice}>
            <p className={classes.noticeText}>{notice.text}</p>
            <Button component="a" variant="outline" size="compact" href={notice.link.href}>
              {notice.link.label}
            </Button>
          </div>
        )}
        <div className={classes.columns}>
          <div className={classes.facts}>{facts}</div>
          <article className={classes.body} lang={lang}>
            {children}
          </article>
        </div>
      </div>
    </PageContainer>
  );
}
