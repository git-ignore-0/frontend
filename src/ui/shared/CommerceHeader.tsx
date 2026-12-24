"use client";

// Figma Commerce / Header 33:1350. The Wide/Narrow switch is in the CSS module (container `nfv`).
import { ActionIcon, Drawer } from "@mantine/core";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import classes from "./CommerceHeader.module.css";
import { MenuIcon, ShoppingBagIcon, UserIcon } from "./icons";
import { isPlainPrimaryClick } from "./link-click";

export type NavId = "home" | "about" | "workshops" | "csa" | "tracker" | "store" | "account";
export type NavItem = { id: NavId; label: string; href: string };
export type HeaderLocale = "vi" | "en";

const LOCALES: HeaderLocale[] = ["vi", "en"];

type PublicLinksProps = {
  items: NavItem[];
  active: NavId | null;
  variant: "bar" | "menu";
  /**
   * Called for unmodified primary clicks only. Call `event.preventDefault()` to switch screens
   * in-app; otherwise, and for modified clicks, the link follows its `href`.
   */
  onNavigate: (id: NavId, event: MouseEvent<HTMLAnchorElement>) => void;
};

/** The public links: a row in the Wide header, a column in the Narrow menu. */
export function PublicLinks({ items, active, variant, onNavigate }: PublicLinksProps) {
  return (
    <ul className={variant === "bar" ? classes.bar : classes.menu}>
      {items.map(({ id, label, href }) => (
        <li key={id}>
          <a
            className={variant === "bar" ? classes.barLink : classes.menuLink}
            href={href}
            aria-current={id === active ? "page" : undefined}
            onClick={(event) => {
              if (isPlainPrimaryClick(event)) onNavigate(id, event);
            }}
          >
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}

export type CommerceHeaderProps = {
  items: NavItem[];
  active: NavId | null;
  cartCount: number;
  labels: { cart: string; account: string; menu: string; close: string };
  onNavigate: PublicLinksProps["onNavigate"];
  onCart: () => void;
  onAccount: () => void;
  brand?: ReactNode;
  locale?: HeaderLocale;
  /** The VI / EN toggle is shown only with this callback. */
  onLocaleChange?: (locale: HeaderLocale) => void;
};

export function CommerceHeader({
  items,
  active,
  cartCount,
  labels,
  onNavigate,
  onCart,
  onAccount,
  brand,
  locale = "vi",
  onLocaleChange,
}: CommerceHeaderProps) {
  const [menuOpened, setMenuOpened] = useState(false);
  const closeMenu = () => setMenuOpened(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  // The menu belongs to the Narrow layout. When the container widens, its CSS hides the button,
  // so the open menu closes with it instead of covering the Wide page.
  useEffect(() => {
    const button = menuButton.current;
    if (!menuOpened || !button || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (button.offsetWidth === 0) setMenuOpened(false);
    });
    observer.observe(button);
    return () => observer.disconnect();
  }, [menuOpened]);
  const account = active === "account";

  return (
    <header className={classes.root} data-active={active ?? "none"}>
      <div className={classes.brand}>
        {brand ?? (
          <>
            <span className={classes.brandName}>Natural Farming</span>
            <span className={classes.brandCountry}>VIETNAM</span>
          </>
        )}
      </div>

      <nav className={classes.nav} aria-label={labels.menu}>
        <PublicLinks items={items} active={active} variant="bar" onNavigate={onNavigate} />
      </nav>

      <div className={classes.actions}>
        {onLocaleChange ? (
          <div className={classes.locales}>
            {LOCALES.map((code, index) => (
              <span key={code} className={classes.localeItem}>
                {index > 0 ? <span aria-hidden="true">/</span> : null}
                <button
                  type="button"
                  className={classes.locale}
                  lang={code}
                  aria-pressed={code === locale}
                  onClick={() => onLocaleChange(code)}
                >
                  {code.toUpperCase()}
                </button>
              </span>
            ))}
          </div>
        ) : null}

        <ActionIcon
          className={classes.action}
          variant="transparent"
          size={36}
          aria-label={cartCount > 0 ? `${labels.cart} (${cartCount})` : labels.cart}
          onClick={onCart}
        >
          <ShoppingBagIcon />
          {cartCount > 0 ? (
            <span className={classes.cartCount} aria-hidden="true">
              {cartCount}
            </span>
          ) : null}
        </ActionIcon>

        <ActionIcon
          className={classes.action}
          variant="transparent"
          size={36}
          aria-label={labels.account}
          aria-current={account ? "page" : undefined}
          onClick={onAccount}
        >
          <UserIcon />
        </ActionIcon>

        <ActionIcon
          ref={menuButton}
          className={`${classes.action} ${classes.menuButton}`}
          variant="transparent"
          size={36}
          aria-label={labels.menu}
          aria-haspopup="dialog"
          aria-expanded={menuOpened}
          onClick={() => setMenuOpened(true)}
        >
          <MenuIcon />
        </ActionIcon>
      </div>

      <Drawer
        opened={menuOpened}
        onClose={closeMenu}
        position="right"
        size="100%"
        title={labels.menu}
        closeButtonProps={{ "aria-label": labels.close }}
        classNames={{
          header: classes.drawerHeader,
          title: classes.drawerTitle,
          body: classes.drawerBody,
        }}
      >
        <nav aria-label={labels.menu}>
          <PublicLinks
            items={items}
            active={active}
            variant="menu"
            onNavigate={(id, event) => {
              closeMenu();
              onNavigate(id, event);
            }}
          />
        </nav>
      </Drawer>
    </header>
  );
}
