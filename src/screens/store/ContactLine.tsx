import { useSiteSettings } from "@/hooks/useSiteSettings";
import { contactPresentation } from "@/lib/contact-settings";
import type { Locale } from "@/types";
import text from "@/ui/shared/Text.module.css";

/** How to reach the store, after `label`; nothing when it gives neither a phone nor an email. */
export function ContactLine({ label, locale }: { label: string; locale: Locale }) {
  const { phone, phoneHref, email } = contactPresentation(useSiteSettings(locale));
  if (!phone && !email) return null;
  return (
    <p className={`${text.caption} ${text.muted}`}>
      {label}: {phone && <a href={phoneHref}>{phone}</a>}
      {phone && email ? " · " : null}
      {email && <a href={`mailto:${email}`}>{email}</a>}
    </p>
  );
}
