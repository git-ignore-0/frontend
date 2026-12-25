// What every account tab says while its data loads and when it could not be loaded.
import type { Locale } from "@/types";

type AccountStateCopy = { loading: string; errorTitle: string; errorBody: string; retry: string };

export const ACCOUNT_STATE_COPY: Record<Locale, AccountStateCopy> = {
  vi: {
    loading: "Đang tải",
    errorTitle: "Không thể tải thông tin",
    errorBody: "Vui lòng kiểm tra kết nối và thử lại.",
    retry: "Thử lại",
  },
  en: {
    loading: "Loading",
    errorTitle: "Unable to load information",
    errorBody: "Please check your connection and try again.",
    retry: "Try again",
  },
};
