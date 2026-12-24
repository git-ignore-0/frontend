// Figma AccountNavigation 8:505: `sidebar` is its Desktop state, `hub` its MobileHub state.
import { UnstyledButton } from "@mantine/core";
import { useId } from "react";
import { AccountIcon, ChevronIcon, type AccountNavIcon } from "../../shared/icons";
import card from "../../shared/Card.module.css";
import classes from "./AccountNavigation.module.css";

export type { AccountNavIcon };

export type AccountNavItem = { id: string; label: string; icon: AccountNavIcon };

export type AccountNavigationProps = {
  title: string;
  items: AccountNavItem[];
  /** The current page; only the sidebar shows it. */
  activeId?: string;
  variant: "sidebar" | "hub";
  onSelect: (id: string) => void;
  /** Not a page: below the divider, never active, no chevron. */
  logout: { label: string; onLogout: () => void };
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
        {items.map(({ id, label, icon }) => (
          <li key={id}>
            <UnstyledButton
              className={classes.row}
              aria-current={variant === "sidebar" && id === activeId ? "page" : undefined}
              onClick={() => onSelect(id)}
            >
              <span className={classes.content}>
                <AccountIcon icon={icon} />
                <span className={classes.text}>{label}</span>
              </span>
              {variant === "hub" && <ChevronIcon direction="right" />}
            </UnstyledButton>
          </li>
        ))}
      </ul>
      <div className={card.divider} aria-hidden="true" />
      <UnstyledButton className={classes.row} onClick={logout.onLogout}>
        <span className={classes.content}>
          <AccountIcon icon="logout" />
          <span className={classes.text}>{logout.label}</span>
        </span>
      </UnstyledButton>
    </nav>
  );
}
