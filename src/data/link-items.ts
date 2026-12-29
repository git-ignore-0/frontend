import { externalLinkLabel } from "@/lib/site-links";
import type { Locale } from "@/types";
import type { LinkItem } from "@/ui/shared/links";

/** A link list item; a link to another site says that it opens a new tab. */
export function toLinkItem(
  { id, label, href, external }: { id: string; label: string; href: string; external?: boolean },
  locale: Locale,
): LinkItem {
  return external
    ? { id, label, href, external: true, ariaLabel: externalLinkLabel(label, locale) }
    : { id, label, href };
}
