import {copyTextToClipboard} from "@/lib/clipboard";
import type {Locale} from "@/types";

export type ToastTone = "success" | "error";

export async function copyWithFeedback(
  value: string,
  locale: Locale,
  notify: (message: string, tone?: ToastTone) => void,
  isCurrent: () => boolean = () => true,
): Promise<boolean> {
  if (!isCurrent()) return false;
  try {
    await copyTextToClipboard(value);
  } catch {
    if (isCurrent()) {
      notify(locale === "vi" ? "Không thể sao chép. Vui lòng thử lại." : "Could not copy. Please try again.", "error");
    }
    return false;
  }
  if (!isCurrent()) return false;
  notify(locale === "vi" ? "Đã sao chép" : "Copied", "success");
  return true;
}
