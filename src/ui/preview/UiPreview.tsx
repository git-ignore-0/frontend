"use client";

import { Fragment, type ReactNode } from "react";
import { AccountPreview } from "./sections/AccountPreview";
import { CartPreview } from "./sections/CartPreview";
import { CheckoutPreview } from "./sections/CheckoutPreview";
import { CsaPreview } from "./sections/CsaPreview";
import { FoundationPreview } from "./sections/FoundationPreview";
import { SharedPreview } from "./sections/SharedPreview";
import { ShellPreview } from "./sections/ShellPreview";
import { StoriesPreview } from "./sections/StoriesPreview";
import { StorePreview } from "./sections/StorePreview";
import { TrackerPreview } from "./sections/TrackerPreview";
import { WorkshopPreview } from "./sections/WorkshopPreview";
import classes from "./UiPreview.module.css";

export type PreviewSection = { id: string; title: string; render: () => ReactNode };

/** One entry per component batch. */
export const previewSections: PreviewSection[] = [
  { id: "1a", title: "1a · Foundation", render: () => <FoundationPreview /> },
  { id: "1b", title: "1b · Shared", render: () => <SharedPreview /> },
  { id: "1c", title: "1c · Store", render: () => <StorePreview /> },
  { id: "1d", title: "1d · Cart", render: () => <CartPreview /> },
  { id: "1e", title: "1e · Checkout & Orders", render: () => <CheckoutPreview /> },
  { id: "1f", title: "1f · Account", render: () => <AccountPreview /> },
  { id: "1g", title: "1g · CSA", render: () => <CsaPreview /> },
  { id: "2", title: "2 · App shell", render: () => <ShellPreview /> },
  { id: "5a", title: "5a · Theo dõi nông trại", render: () => <TrackerPreview /> },
  { id: "5b", title: "5b · Workshop", render: () => <WorkshopPreview /> },
  { id: "5c", title: "5c · Lời chứng", render: () => <StoriesPreview /> },
];

export function UiPreview() {
  return (
    <main className={classes.root}>
      <h1 className={classes.title}>NFV UI preview</h1>
      {previewSections.length === 0 ? (
        <p className={classes.empty}>Chưa có component</p>
      ) : (
        <Fragment>
          <nav aria-label="Mục lục">
            <ul className={classes.toc}>
              {previewSections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ul>
          </nav>
          {previewSections.map((section) => (
            <section key={section.id} id={section.id} className={classes.section}>
              <h2 className={classes.heading}>{section.title}</h2>
              {section.render()}
            </section>
          ))}
        </Fragment>
      )}
    </main>
  );
}
