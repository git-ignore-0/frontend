// Figma StoreBanner 110:5440: copy over a warm wash on the left of a full-bleed photo.
import { Button } from "@mantine/core";
import { FallbackImage } from "../../shared/FallbackImage";
import classes from "./StoreBanner.module.css";

export type StoreBannerProps = {
  title: string;
  description: string;
  ctaLabel: string;
  onCta: () => void;
  imageSrc: string;
  /** Empty for a decorative photo. */
  imageAlt?: string;
};

export function StoreBanner({
  title,
  description,
  ctaLabel,
  onCta,
  imageSrc,
  imageAlt = "",
}: StoreBannerProps) {
  return (
    <div className={classes.root}>
      {/* A photo that fails to load leaves the plain banner, not a broken-image icon. */}
      <FallbackImage className={classes.picture} src={imageSrc} alt={imageAlt} />
      <div className={classes.copy}>
        <h2 className={classes.title}>{title}</h2>
        <p className={classes.description}>{description}</p>
        <Button className={classes.cta} onClick={onCta}>
          {ctaLabel}
        </Button>
      </div>
    </div>
  );
}
