// Product picture slot of CartItem, ProductCard, ProductRow and OrderCard; the caller's class sets
// its size.
import type { ReactNode } from "react";
import { FallbackImage } from "./FallbackImage";
import classes from "./Thumbnail.module.css";

export function Thumbnail({
  src,
  alt = "",
  className,
  children,
}: {
  src?: string;
  alt?: string;
  className: string;
  /** Shown centred when there is no picture or it fails to load. */
  children?: ReactNode;
}) {
  return (
    <div className={`${classes.root} ${className}`}>
      <FallbackImage
        className={classes.picture}
        src={src}
        alt={alt}
        fit="cover"
        loading="lazy"
        fallback={children}
      />
    </div>
  );
}

/** The caption of an empty picture slot; nothing without a text. */
export function ImagePlaceholder({ text }: { text?: string }) {
  return text ? <span className={classes.placeholder}>{text}</span> : null;
}
