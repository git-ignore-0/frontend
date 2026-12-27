// The benefit tabs of the account (Figma Rewards 379:17201).
import type { Locale } from "@/types";

type BenefitsCopy = {
  balanceLabel: string;
  pointsUnit: string;
  historyTitle: string;
  emptyTitle: string;
  emptyBody: string;
};

export const BENEFITS_COPY: Record<Locale, BenefitsCopy> = {
  vi: {
    balanceLabel: "Điểm hiện có",
    pointsUnit: "điểm",
    historyTitle: "Lịch sử điểm",
    emptyTitle: "Chưa có giao dịch điểm",
    emptyBody: "Thông tin sẽ hiển thị tại đây khi có dữ liệu.",
  },
  en: {
    balanceLabel: "Available points",
    pointsUnit: "points",
    historyTitle: "Points history",
    emptyTitle: "No points activity yet",
    emptyBody: "Information will appear here when available.",
  },
};
