// The NFV Badge (Figma 3:182): a tone from the Figma set, typed, instead of a free colour name.
import { Badge } from "@mantine/core";
import type { ReactNode } from "react";
import type { NfvBadgeTone } from "../theme/components";

export type StatusBadgeProps = {
  tone: NfvBadgeTone;
  /** The 24px badge of cards and lists; the default is the 26px one. */
  compact?: boolean;
  className?: string;
  children: ReactNode;
};

export function StatusBadge({ tone, compact, className, children }: StatusBadgeProps) {
  return (
    <Badge className={className} color={tone} size={compact ? "compact" : undefined}>
      {children}
    </Badge>
  );
}
