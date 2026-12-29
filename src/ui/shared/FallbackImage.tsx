"use client";

// A picture that gives way to `fallback` when it has no source or fails to load, instead of the
// browser's broken-image icon. A new source is tried again.
import { Image } from "@mantine/core";
import { useState, type ReactNode } from "react";

export type FallbackImageProps = {
  src?: string;
  /** Other sizes of the same picture. */
  srcSet?: string;
  /** How wide the picture is drawn, for the choice from `srcSet`. */
  sizes?: string;
  alt: string;
  className?: string;
  fit?: "cover" | "contain";
  loading?: "lazy" | "eager";
  /** Set to `false` for a picture that must not be pulled off the page. */
  draggable?: boolean;
  referrerPolicy?: "no-referrer";
  fallback?: ReactNode;
  onFail?: () => void;
  /** Drawn with the picture, not with the fallback. */
  overlay?: ReactNode;
};

/**
 * A picture of the server's page may fail before React listens to it. Set again, it loads again and
 * its event is heard.
 */
function replayFailure(image: HTMLImageElement | null) {
  const src = image?.getAttribute("src");
  if (src && image?.complete && image.naturalWidth === 0) image.setAttribute("src", src);
}

export function FallbackImage({
  src,
  alt,
  fallback = null,
  overlay,
  onFail,
  ...image
}: FallbackImageProps) {
  const [failedSrc, setFailedSrc] = useState<string>();
  if (!src || failedSrc === src) return fallback;
  return (
    <>
      <Image
        {...image}
        ref={replayFailure}
        src={src}
        alt={alt}
        onError={() => {
          setFailedSrc(src);
          onFail?.();
        }}
      />
      {overlay}
    </>
  );
}
