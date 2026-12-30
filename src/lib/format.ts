import {formatDate} from "./date-format";

export const money = (value: number | bigint) => {
  const amount = typeof value === "bigint" ? (value < 0 ? 0 : value) : Math.max(0, Math.round(value));
  return amount.toLocaleString("vi-VN") + "đ";
};
export const formatAddress = (a: {detail?: string; ward?: string; city?: string}) =>
  [a.detail, a.ward, a.city].map(x => String(x ?? "").trim()).filter(Boolean).join(", ");
export function dateLabel(date?: string | number | null): string {
  return formatDate(date);
}
/** A number of points, with the typographic minus. */
export const formatPoints = (value: number, locale: "vi" | "en") =>
  `${value < 0 ? "−" : ""}${Math.abs(value).toLocaleString(locale === "en" ? "en-US" : "vi-VN")}`;
/** Coins, worth one đồng each. */
export const formatXu = (value: number, locale: "vi" | "en") => `${formatPoints(value, locale)} xu`;
