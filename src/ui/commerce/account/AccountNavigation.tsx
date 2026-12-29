// Figma AccountNavigation 8:505: `sidebar` is its Desktop state, `hub` its MobileHub state.
import { UnstyledButton } from "@mantine/core";
import { useId, type MouseEvent } from "react";
import { AccountIcon, ChevronIcon, type AccountNavIcon } from "../../shared/icons";
import { isPlainPrimaryClick } from "../../shared/link-click";
import card from "../../shared/Card.module.css";
import classes from "./AccountNavigation.module.css";

export type { AccountNavIcon };

export type AccountNavItem = { id: string; label: string; href: string; icon: AccountNavIcon };

export type AccountNavigationProps = {
  title: string;
  items: AccountNavItem[];
  /** The current page; only the sidebar shows it. */
  activeId?: string;
  variant: "sidebar" | "hub";
  /**
   * Called for unmodified primary clicks only. Call `event.preventDefault()` to switch in-app;
   * otherwise the row follows its `href`.
   */
  onSelect?: (id: string, event: MouseEvent<HTMLAnchorElement>) => void;
  /**
   * Not a page: below the divider, never active, no chevron. A plain form POST of `fields` to
   * `action`, so it works without React handlers.
   */
  logout: { label: string; action: string; fields: Record<string, string> };
};

export function AccountNavigation({
  title,
  items,
  activeId,
  variant,
  onSelect,
  logout,
}: AccountNavigationProps) {
  const titleId = useId();
  return (
    <nav className={`${card.card} ${classes.root}`} data-state={variant} aria-labelledby={titleId}>
      <span id={titleId} className={classes.title}>
        {title}
      </span>
      <ul className={classes.list}>
        {items.map(({ id, label, href, icon }) => (
          <li key={id}>
            <a
              className={classes.row}
              href={href}
              data-item={id}
              aria-current={variant === "sidebar" && id === activeId ? "page" : undefined}
              onClick={(event) => {
                if (isPlainPrimaryClick(event)) onSelect?.(id, event);
              }}
            >
              <span className={classes.content}>
                <AccountIcon icon={icon} />
                <span className={classes.text}>{label}</span>
              </span>
              {variant === "hub" && <ChevronIcon direction="right" />}
            </a>
          </li>
        ))}
      </ul>
      <div className={card.divider} aria-hidden="true" />
      <form method="post" action={logout.action}>
        {Object.entries(logout.fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <UnstyledButton type="submit" className={classes.row}>
          <span className={classes.content}>
            <AccountIcon icon="logout" />
            <span className={classes.text}>{logout.label}</span>
          </span>
        </UnstyledButton>
      </form>
    </nav>
  );
}
