"use client";

// Figma Commerce / Header 33:1350. The Wide/Narrow switch is in the CSS module (container `nfv`).
import { ActionIcon, Drawer } from "@mantine/core";
import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { nfvTokens } from "../theme/tokens";
import classes from "./CommerceHeader.module.css";
import drawer from "./Drawer.module.css";
import { MenuIcon, ShoppingBagIcon, UserIcon } from "./icons";
import layout from "./Layout.module.css";
import { ExternalAwareLink, type LinkItem } from "./links";

export type HeaderLocale = "vi" | "en";

const LOCALES: HeaderLocale[] = ["vi", "en"];

type PublicLinksProps = {
  items: LinkItem[];
  active: string | null;
  variant: "bar" | "menu";
  /**
   * Called for unmodified primary clicks on internal links only. Call `event.preventDefault()` to switch screens
   * in-app; otherwise, and for modified clicks, the link follows its `href`.
   */
  onNavigate: (id: string, event: MouseEvent<HTMLAnchorElement>) => void;
  /** Called for unmodified primary clicks on external links, which always follow their `href`. */
  onExternal?: () => void;
};

/** The public links: a row in the Wide header, a column in the Narrow menu. */
export function PublicLinks({ items, active, variant, onNavigate, onExternal }: PublicLinksProps) {
  return (
    <ul className={variant === "bar" ? classes.bar : classes.menu}>
      {items.map((item) => (
        <li key={item.id}>
          <ExternalAwareLink
            item={item}
            className={variant === "bar" ? classes.barLink : classes.menuLink}
            current={item.id === active}
            onNavigate={(event) => onNavigate(item.id, event)}
            onExternal={onExternal}
          />
        </li>
      ))}
    </ul>
  );
}

function LocaleToggle({
  locale,
  onLocaleChange,
}: {
  locale: HeaderLocale;
  onLocaleChange: (locale: HeaderLocale) => void;
}) {
  return (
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
  );
}

export type CommerceHeaderProps = {
  items: LinkItem[];
  /** The id of the current link in `items` or `menuItems`, if any. */
  active: string | null;
  /** The current page belongs to the account button. */
  accountActive: boolean;
  /** Links listed only in the menu, after `items`. */
  menuItems?: LinkItem[];
  /** Menu content below the links. */
  menuExtra?: ReactNode;
  cartCount: number;
  /**
   * `navigation` names the link landmarks, `openMenu` the menu button and `menu` titles the menu.
   * `language` captions its VI / EN row.
   */
  labels: {
    cart: string;
    account: string;
    navigation: string;
    openMenu: string;
    menu: string;
    close: string;
    language: string;
  };
  onNavigate: PublicLinksProps["onNavigate"];
  onCart: () => void;
  onAccount: () => void;
  brand: ReactNode;
  locale?: HeaderLocale;
  /** The VI / EN toggles are shown only with this callback. */
  onLocaleChange?: (locale: HeaderLocale) => void;
};

export function CommerceHeader({
  items,
  active,
  accountActive,
  menuItems,
  menuExtra,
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
  const languageId = useId();

  // The menu belongs to the layouts below Wide. When the container widens, CSS hides the button,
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

  return (
    <header className={classes.root} data-active={active ?? "none"}>
      <div className={`${layout.gutter} ${classes.inner}`}>
        <div className={classes.brand}>{brand}</div>

        <nav className={classes.nav} aria-label={labels.navigation}>
          <PublicLinks items={items} active={active} variant="bar" onNavigate={onNavigate} />
        </nav>

        <div className={classes.actions}>
          {onLocaleChange ? <LocaleToggle locale={locale} onLocaleChange={onLocaleChange} /> : null}

          <ActionIcon
            className={classes.action}
            variant="transparent"
            size={nfvTokens.control.compact}
            aria-label={cartCount > 0 ? `${labels.cart} (${cartCount})` : labels.cart}
            aria-haspopup="dialog"
            onClick={onCart}
          >
            <ShoppingBagIcon />
            {cartCount > 0 ? (
              <span className={classes.cartCount} aria-hidden="true">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            ) : null}
          </ActionIcon>

          <ActionIcon
            className={classes.action}
            variant="transparent"
            size={nfvTokens.control.compact}
            aria-label={labels.account}
            aria-current={accountActive ? "page" : undefined}
            onClick={onAccount}
          >
            <UserIcon />
          </ActionIcon>

          <ActionIcon
            ref={menuButton}
            className={`${classes.action} ${classes.menuButton}`}
            variant="transparent"
            size={nfvTokens.control.compact}
            aria-label={labels.openMenu}
            aria-haspopup="dialog"
            aria-expanded={menuOpened}
            onClick={() => setMenuOpened(true)}
          >
            <MenuIcon />
          </ActionIcon>
        </div>
      </div>

      <Drawer
        opened={menuOpened}
        onClose={closeMenu}
        position="right"
        title={labels.menu}
        closeButtonProps={{ "aria-label": labels.close }}
        classNames={{
          root: classes.menuDrawer,
          header: drawer.header,
          title: drawer.title,
          body: drawer.body,
        }}
      >
        <nav aria-label={labels.navigation}>
          <PublicLinks
            items={menuItems ? [...items, ...menuItems] : items}
            active={active}
            variant="menu"
            onNavigate={(id, event) => {
              closeMenu();
              onNavigate(id, event);
            }}
            onExternal={closeMenu}
          />
        </nav>
        {menuExtra ? <div className={classes.menuExtra}>{menuExtra}</div> : null}
        {onLocaleChange ? (
          <div className={classes.menuLanguage} role="group" aria-labelledby={languageId}>
            <span id={languageId}>{labels.language}</span>
            <LocaleToggle locale={locale} onLocaleChange={onLocaleChange} />
          </div>
        ) : null}
      </Drawer>
    </header>
  );
}
