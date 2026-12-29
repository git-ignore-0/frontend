// Figma StoreBanner 110:5440: copy over a warm wash on the left of a full-bleed photo.
// Needs an `nfv` query container above it (PageContainer).
import { Button } from "@mantine/core";
import { FallbackImage } from "../../shared/FallbackImage";
import classes from "./StoreBanner.module.css";

export type StoreBannerProps = {
  title: string;
  description: string;
  /** Below 768 px, in place of `title` and `description` (Figma Mobile has shorter copy). */
  narrow?: { title: string; description: string };
  ctaLabel: string;
  onCta: () => void;
  imageSrc: string;
  /** Empty for a decorative photo. */
  imageAlt?: string;
  /** `h1` when the banner is the page heading. */
  titleAs?: "h1" | "h2";
};

/** One copy per width; `display: none` keeps the other one from screen readers too. */
function Copy({ wide, narrow }: { wide: string; narrow?: string }) {
  if (narrow === undefined) return wide;
  return (
    <>
      <span className={classes.wideCopy}>{wide}</span>
      <span className={classes.narrowCopy}>{narrow}</span>
    </>
  );
}

export function StoreBanner({
  title,
  description,
  narrow,
  ctaLabel,
  onCta,
  imageSrc,
  imageAlt = "",
  titleAs: Title = "h2",
}: StoreBannerProps) {
  return (
    <div className={classes.root}>
      {/* A photo that fails to load leaves the plain banner, not a broken-image icon. */}
      <FallbackImage className={classes.picture} src={imageSrc} alt={imageAlt} />
      <div className={classes.copy}>
        <Title className={classes.title}>
          <Copy wide={title} narrow={narrow?.title} />
        </Title>
        <p className={classes.description}>
          <Copy wide={description} narrow={narrow?.description} />
        </p>
        <Button className={classes.cta} onClick={onCta}>
          {ctaLabel}
        </Button>
      </div>
    </div>
  );
}
