// The benefit tabs of the account (Figma Rewards 379:17201).
import type { Locale } from "@/types";

type BenefitsCopy = {
  balanceLabel: string;
  pointsUnit: string;
  historyTitle: string;
  loading: string;
  loadingMore: string;
  moreError: string;
  retry: string;
  errorTitle: string;
  errorBody: string;
  emptyTitle: string;
  emptyBody: string;
};

export const BENEFITS_COPY: Record<Locale, BenefitsCopy> = {
  vi: {
    balanceLabel: "Điểm hiện có",
    pointsUnit: "điểm",
    historyTitle: "Lịch sử điểm",
    loading: "Đang tải",
    loadingMore: "Đang tải thêm…",
    moreError: "Không tải được thêm dữ liệu.",
    retry: "Thử lại",
    errorTitle: "Không thể tải thông tin",
    errorBody: "Vui lòng kiểm tra kết nối và thử lại.",
    emptyTitle: "Chưa có giao dịch điểm",
    emptyBody: "Thông tin sẽ hiển thị tại đây khi có dữ liệu.",
  },
  en: {
    balanceLabel: "Available points",
    pointsUnit: "points",
    historyTitle: "Points history",
    loading: "Loading",
    loadingMore: "Loading more…",
    moreError: "Could not load more items.",
    retry: "Try again",
    errorTitle: "Unable to load information",
    errorBody: "Please check your connection and try again.",
    emptyTitle: "No points activity yet",
    emptyBody: "Information will appear here when available.",
  },
};
