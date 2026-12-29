// The addresses a stored rich text may use.
const LOCAL_HTTP = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/;

function parsed(value: string): string | null {
  try {
    return new URL(value).toString();
  } catch {
    return null;
  }
}

/** Links leave only for https, mailto or a local development server. */
export function safeRichLink(value: unknown): string | null {
  const href = typeof value === "string" ? parsed(value) : null;
  return href && (/^(https:|mailto:)/.test(href) || LOCAL_HTTP.test(href)) ? href : null;
}

/** A picture of this site or of any web address. */
export function safeRichImage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (/^\/(?!\/)/.test(value)) return value;
  const src = parsed(value);
  return src && /^https?:/.test(src) ? src : null;
}
