"use client";

import { BrandLogo } from "@/components/brand/BrandLogo";
import { FOOTER_COPY, footerNavigationLinks, resolveFooterLink } from "@/data/footer-navigation";
import { toLinkItem } from "@/data/link-items";
import { SHELL_COPY } from "@/data/shell-copy";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { contactPresentation } from "@/lib/contact-settings";
import { organizationJsonLd, serializeJsonLd } from "@/lib/organization-json-ld";
import { useNFV } from "@/state/NFVContext";
import { CommerceFooter } from "@/ui/shared/CommerceFooter";

/** Maps site settings onto the shared footer and publishes the organization's structured data. */
export function SiteFooter() {
  const { ui } = useNFV();
  const copy = FOOTER_COPY[ui.locale];
  const settings = useSiteSettings(ui.locale);
  const { email, phone, phoneHref, facebook, youtube } = contactPresentation(settings);
  const items = [
    ...(email ? [{ label: copy.emailLabel, value: email, href: `mailto:${email}` }] : []),
    ...(phone ? [{ label: copy.phoneLabel, value: phone, href: phoneHref }] : []),
  ];
  const socials = (
    [
      ["Facebook", facebook],
      ["YouTube", youtube],
    ] as const
  )
    .filter(([, href]) => href)
    .map(([label, href]) => toLinkItem({ id: label, label, href, external: true }, ui.locale));
  const links = footerNavigationLinks(settings).map((link) =>
    toLinkItem(resolveFooterLink(link, ui.locale, settings), ui.locale),
  );

  return (
    <>
      <CommerceFooter
        brand={<BrandLogo locale={ui.locale} variant="footer" />}
        title="Natural Farming Vietnam"
        description={copy.description}
        contact={{
          title: copy.contactTitle,
          items,
          socials,
          note: copy.contactNote,
        }}
        links={links}
        labels={SHELL_COPY[ui.locale].footer}
        legal={`© ${new Date().getFullYear()} Natural Farming Vietnam. ${copy.legal}`}
        closing={copy.closing}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(organizationJsonLd(settings)) }}
      />
    </>
  );
}
