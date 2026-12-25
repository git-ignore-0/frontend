// Figma "Account shell" 149:4500 (Wide) and 149:4619 (Narrow), and the hub 33:1829: the account
// navigation beside a content pane. Below 1280 px one of them shows at a time.
import { VisuallyHidden } from "@mantine/core";
import type { ReactNode, Ref } from "react";
import { BackLink, type BackLinkProps } from "../../shared/BackLink";
import { PageContainer } from "../../shared/PageContainer";
import classes from "./AccountFrame.module.css";
import { AccountNavigation, type AccountNavigationProps } from "./AccountNavigation";

export type AccountFrameProps = {
  /** The page's `h1`, for screen readers only. */
  title: string;
  /** Shared by the sidebar and the hub. */
  navigation: Omit<AccountNavigationProps, "variant">;
  /** Below 1280 px: the hub in place of the pane, which stays mounted. */
  hubOpen: boolean;
  /** Below 1280 px, over the pane. */
  back: BackLinkProps;
  /** Names the pane. */
  contentLabel: string;
  /** The pane; it takes focus from code only. */
  contentRef?: Ref<HTMLElement>;
  /** The element that is `display: none` below 1280 px. */
  sidebarRef?: Ref<HTMLDivElement>;
  children: ReactNode;
};

export function AccountFrame({
  title,
  navigation,
  hubOpen,
  back,
  contentLabel,
  contentRef,
  sidebarRef,
  children,
}: AccountFrameProps) {
  return (
    <PageContainer spacing="page">
      <VisuallyHidden component="h1">{title}</VisuallyHidden>
      <div className={classes.root}>
        <div ref={sidebarRef} className={classes.sidebar}>
          <AccountNavigation {...navigation} variant="sidebar" />
        </div>
        <div className={classes.narrow}>
          {hubOpen ? <AccountNavigation {...navigation} variant="hub" /> : <BackLink {...back} />}
        </div>
        <section
          ref={contentRef}
          className={classes.content}
          data-hub-open={hubOpen || undefined}
          aria-label={contentLabel}
          tabIndex={-1}
        >
          {children}
        </section>
      </div>
    </PageContainer>
  );
}
