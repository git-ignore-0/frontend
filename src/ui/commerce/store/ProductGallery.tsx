"use client";

// Figma ProductGallery 128:5654. Uncontrolled: it starts on the cover; give it a `key` per product.
import { UnstyledButton } from "@mantine/core";
import { useState } from "react";
import { FallbackImage } from "../../shared/FallbackImage";
import { ImagePlaceholder } from "../../shared/Thumbnail";
import classes from "./ProductGallery.module.css";

const MAX_IMAGES = 5;

export type ProductGalleryProps = {
  /** In order, the first is the cover; at most five are shown. */
  images: { src: string; alt: string }[];
  /** Accessible name of a thumbnail; `position` starts at 1. */
  thumbnailLabel: (position: number, total: number) => string;
  /** Shown when there is no image or it fails to load. */
  placeholder?: string;
};

export function ProductGallery({ images, thumbnailLabel, placeholder }: ProductGalleryProps) {
  const [index, setIndex] = useState(0);
  const shown = images.slice(0, MAX_IMAGES);
  // The list may shrink under a selection.
  const selected = index < shown.length ? index : 0;
  const main = shown[selected];
  return (
    <div className={classes.root}>
      <div className={classes.main}>
        <FallbackImage
          className={classes.picture}
          src={main?.src}
          alt={main?.alt ?? ""}
          fallback={<ImagePlaceholder text={placeholder} />}
        />
      </div>
      {shown.length > 1 && (
        <div className={classes.thumbnails}>
          {shown.map(({ src }, position) => (
            <UnstyledButton
              key={`${position}:${src}`}
              className={classes.thumbnail}
              aria-label={thumbnailLabel(position + 1, shown.length)}
              aria-pressed={position === selected}
              onClick={() => setIndex(position)}
            >
              <FallbackImage className={classes.picture} src={src} alt="" loading="lazy" />
            </UnstyledButton>
          ))}
        </div>
      )}
    </div>
  );
}
