import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isUiPreviewEnabled } from "@/ui/foundation/preview-gate";
import { UiPreview } from "@/ui/preview/UiPreview";

export const metadata: Metadata = { robots: { index: false } };

export default function UiPreviewPage() {
  if (!isUiPreviewEnabled(process.env)) notFound();
  return <UiPreview />;
}
