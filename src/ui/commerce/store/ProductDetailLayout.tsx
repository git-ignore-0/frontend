// Figma ProductDetail 123:5490 / 123:5549: breadcrumb, then gallery beside the purchase column
// (stacked below 768), then the description. Sits inside `PageContainer`, which is its container.
import { Breadcrumbs } from "@mantine/core";
import type { ReactNode } from "react";
import { ExternalAwareLink, type LinkItem } from "../../shared/links";
import classes from "./ProductDetailLayout.module.css";

export type ProductDetailLayoutProps = {
  /** Links above the current page, outermost first. */
  breadcrumb: LinkItem[];
  /** The current page, shown as text at the end of the breadcrumb. */
  current: string;
  breadcrumbLabel: string;
  gallery: ReactNode;
  purchase: ReactNode;
  /** The product's long description under its heading; left out when there is none. */
  description?: { title: string; content: ReactNode };
};

export function ProductDetailLayout({
  breadcrumb,
  current,
  breadcrumbLabel,
  gallery,
  purchase,
  description,
}: ProductDetailLayoutProps) {
  return (
    <div className={classes.root}>
      <nav aria-label={breadcrumbLabel}>
        <Breadcrumbs
          classNames={{
            root: classes.breadcrumb,
            breadcrumb: classes.item,
            separator: classes.separator,
          }}
        >
          {breadcrumb.map((item) => (
            <ExternalAwareLink key={item.id} item={item} className={classes.link} />
          ))}
          <span className={classes.current} aria-current="page">
            {current}
          </span>
        </Breadcrumbs>
      </nav>
      <div className={classes.overview}>
        <div className={classes.gallery}>{gallery}</div>
        {purchase}
      </div>
      {description ? (
        <section className={classes.description}>
          <h2 className={classes.descriptionTitle}>{description.title}</h2>
          {description.content}
        </section>
      ) : null}
    </div>
  );
}
