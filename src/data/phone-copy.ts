import type { Locale } from "@/types";

/** What is wrong with a phone number, at its field. */
export const PHONE_ERROR_COPY: Record<Locale, { invalid: string; required: string }> = {
  vi: { invalid: "Số điện thoại không hợp lệ", required: "Nhập số điện thoại" },
  en: { invalid: "Invalid phone number", required: "Enter a phone number" },
};
