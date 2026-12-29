import type { MouseEvent } from "react";
import { ExternalIcon } from "./icons";
import { isPlainPrimaryClick } from "./link-click";

/** One link of a link list: header, footer and every later list take this shape. */
export type LinkItem = {
  id: string;
  label: string;
  href: string;
  /** Another site: opens in a new tab and is never passed to `onNavigate`. */
  external?: boolean;
  /** Replaces the visible label for screen readers, e.g. to say that a new tab opens. */
  ariaLabel?: string;
};

/** Anchor attributes of a link to another site, which opens in a new tab. */
export function newTabProps(external?: boolean) {
  return external ? ({ target: "_blank", rel: "noopener noreferrer" } as const) : {};
}

type ExternalAwareLinkProps = {
  item: LinkItem;
  className?: string;
  /** Marks the link as the current page. */
  current?: boolean;
  /**
   * Called for unmodified primary clicks on internal links only. Call `event.preventDefault()` to
   * switch screens in-app; otherwise, and for modified clicks, the link follows its `href`.
   */
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
  /** Called for unmodified primary clicks on external links, which always follow their `href`. */
  onExternal?: () => void;
};

/** An anchor that opens other sites in a new tab, with the external icon and screen-reader label. */
export function ExternalAwareLink({
  item: { label, href, external, ariaLabel },
  className,
  current,
  onNavigate,
  onExternal,
}: ExternalAwareLinkProps) {
  const handled = external ? onExternal : onNavigate;
  return (
    <a
      className={className}
      href={href}
      {...newTabProps(external)}
      aria-label={ariaLabel}
      aria-current={current ? "page" : undefined}
      onClick={
        handled
          ? (event) => {
              if (!isPlainPrimaryClick(event)) return;
              if (external) onExternal?.();
              else onNavigate?.(event);
            }
          : undefined
      }
    >
      {label}
      {external ? <ExternalIcon /> : null}
    </a>
  );
}
