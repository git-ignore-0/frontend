import type { ReactNode } from "react";
import classes from "./CommerceFooter.module.css";
import { ExternalAwareLink, type LinkItem } from "./links";
import { PageContainer } from "./PageContainer";

export type CommerceFooterProps = {
  brand: ReactNode;
  title: string;
  description: string;
  contact: {
    title: string;
    items: { label: string; value: string; href: string }[];
    /** Social profiles on other sites. */
    socials: LinkItem[];
    note: string;
  };
  links: LinkItem[];
  legal: string;
  closing: string;
  /** `links` and `socials` name the footer link and social landmarks. */
  labels: { links: string; socials: string };
};

export function CommerceFooter({
  brand,
  title,
  description,
  contact,
  links,
  legal,
  closing,
  labels,
}: CommerceFooterProps) {
  return (
    <PageContainer as="footer" className={classes.root}>
      <div className={classes.inner}>
        <div className={classes.main}>
          <section aria-label={title}>
            <div className={classes.identity}>
              {brand}
              <strong className={classes.title}>{title}</strong>
            </div>
            <p className={classes.description}>{description}</p>
          </section>

          {/* The id is a link target: "Contact the store" points at #site-contact. */}
          <section id="site-contact">
            <h2 className={classes.heading}>{contact.title}</h2>
            {contact.items.length > 0 ? (
              <dl className={classes.items}>
                {contact.items.map(({ label, value, href }) => (
                  <div key={label}>
                    <dt className={classes.term}>{label}</dt>
                    <dd className={classes.value}>
                      <a href={href}>{value}</a>
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {contact.socials.length > 0 ? (
              <nav className={classes.socials} aria-label={labels.socials}>
                {contact.socials.map((social) => (
                  <ExternalAwareLink key={social.id} item={social} />
                ))}
              </nav>
            ) : null}
            <p className={classes.note}>{contact.note}</p>
          </section>

          <nav className={classes.links} aria-label={labels.links}>
            {links.map((link) => (
              <ExternalAwareLink key={link.id} item={link} />
            ))}
          </nav>
        </div>

        <div className={classes.bottom}>
          <span>{legal}</span>
          <span>{closing}</span>
        </div>
      </div>
    </PageContainer>
  );
}
