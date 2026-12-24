"use client";

import type { MouseEvent } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { GuestAuthActions } from "@/components/auth/GuestAuthActions";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { headerNavItems } from "@/data/header-navigation";
import { activeMainNavId, MAIN_NAV_ACCOUNT, mainNavigationItems } from "@/data/main-navigation";
import { SHELL_COPY } from "@/data/shell-copy";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { syncLocaleRoute } from "@/lib/browser-navigation";
import { useNFV } from "@/state/NFVContext";
import type { Locale } from "@/types";
import { CommerceHeader } from "@/ui/shared/CommerceHeader";

/** Maps app state onto the shared header. Implemented screens switch in-app; other links follow their href. */
export function SiteHeader() {
  const { ui, navigate, patch } = useNFV();
  const { status } = useAuth();
  const settings = useSiteSettings(ui.locale);
  const publicItems = mainNavigationItems(settings);
  const active = activeMainNavId(ui.page);

  function follow(id: string, event: MouseEvent<HTMLAnchorElement>) {
    const screen = [...publicItems, MAIN_NAV_ACCOUNT].find((item) => item.id === id)?.screen;
    if (!screen) return;
    event.preventDefault();
    navigate(screen);
  }

  function switchLocale(next: Locale) {
    if (next === ui.locale || syncLocaleRoute(window, next)) return;
    patch({ locale: next });
  }

  return (
    <CommerceHeader
      brand={<BrandLogo locale={ui.locale} />}
      items={headerNavItems(publicItems, ui.locale)}
      active={active}
      accountActive={active === MAIN_NAV_ACCOUNT.id}
      menuItems={
        status === "authenticated" ? headerNavItems([MAIN_NAV_ACCOUNT], ui.locale) : undefined
      }
      menuExtra={
        status === "guest" || status === "expired" ? (
          // Legacy buttons in the portalled menu keep the old type.
          <div className="nfv-legacy-type">
            <GuestAuthActions locale={ui.locale} variant="drawer" />
          </div>
        ) : undefined
      }
      cartCount={Object.keys(ui.cart).length}
      labels={SHELL_COPY[ui.locale].header}
      locale={ui.locale}
      onLocaleChange={switchLocale}
      onNavigate={follow}
      onCart={() => patch({ cartOpen: true })}
      onAccount={() => navigate("account")}
    />
  );
}
