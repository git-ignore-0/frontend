import { toLinkItem } from "@/data/link-items";
import { resolveMainNavHref, type MainNavItem } from "@/data/main-navigation";
import type { Locale } from "@/types";
import type { LinkItem } from "@/ui/shared/links";

/** Header links keep their real hrefs; a link to another site says that it opens a new tab. */
export function headerNavItems(items: readonly MainNavItem[], locale: Locale): LinkItem[] {
  return items.map((item) =>
    toLinkItem(
      {
        id: item.id,
        label: item.label[locale],
        href: resolveMainNavHref(item, locale),
        external: item.external,
      },
      locale,
    ),
  );
}
