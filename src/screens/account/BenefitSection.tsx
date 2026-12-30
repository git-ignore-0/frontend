"use client";

import { useRef, type ReactNode, type RefObject } from "react";
import { ACCOUNT_STATE_COPY } from "@/data/account-state-copy";
import { useNFV } from "@/state/NFVContext";
import type { CatalogData } from "@/types";
import { DataState } from "@/ui/shared/DataState";
import { SectionHeading } from "@/ui/shared/SectionHeading";

type BenefitResource = "coins" | "rewards" | "referrals";

type BenefitSectionProps<Resource extends BenefitResource> = {
  resource: Resource;
  title: string;
  titleRef?: RefObject<HTMLHeadingElement | null>;
  /** Beside the title, once there is data. */
  action?: ReactNode;
  children: (data: NonNullable<CatalogData[Resource]>) => ReactNode;
};

/** A titled view of a benefit resource: loading and failure in place of its content. */
export function BenefitSection<Resource extends BenefitResource>({
  resource,
  title,
  titleRef,
  action,
  children,
}: BenefitSectionProps<Resource>) {
  const { data, ui, refreshResource } = useNFV();
  const copy = ACCOUNT_STATE_COPY[ui.locale];
  const status = ui.accountFetchState[resource];
  const value = data[resource];
  const ownRef = useRef<HTMLHeadingElement>(null);
  const heading = titleRef ?? ownRef;

  let content;
  let ready = false;
  if (status === "error") {
    content = (
      <DataState
        state="error"
        title={copy.errorTitle}
        description={copy.errorBody}
        actionLabel={copy.retry}
        onAction={() => {
          // The button goes away with the error, so the focus moves to the title.
          heading.current?.focus({ preventScroll: true });
          void refreshResource(resource);
        }}
      />
    );
  } else if (status === "loading" || !value) {
    // Without data and without a status, the first request has not started yet.
    content = <DataState state="loading" title={copy.loading} />;
  } else {
    ready = true;
    content = children(value);
  }

  return (
    <>
      <SectionHeading title={title} titleRef={heading} action={ready ? action : undefined} />
      {content}
    </>
  );
}
