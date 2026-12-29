import type { Locale } from "@/types";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Page and Home use the same translated workshop strings. */
export const WORKSHOP_COPY: Record<
  Locale,
  {
    title: string;
    intro: string;
    upcoming: string;
    past: string;
    emptyUpcoming: string;
    emptyUpcomingBody: string;
    emptyPast: string;
    emptyPastBody: string;
    details: string;
    fallback: string;
    status: Record<"upcoming" | "ongoing" | "completed", string>;
    homeEyebrow: string;
    homeTitle: string;
    homeCta: string;
    count: (count: number) => string;
    /** The month over the day in the date tile, from 1 to 12. */
    month: (month: number) => string;
    loading: string;
    unavailable: string;
    detailUnavailable: string;
    errorBody: string;
    retry: string;
    back: string;
    date: string;
    statusLabel: string;
    facts: string;
    register: string;
    readOriginal: string;
  }
> = {
  vi: {
    title: "Workshop",
    intro: "Gặp gỡ, quan sát và thực hành Natural Farming trong bối cảnh địa phương.",
    upcoming: "Lịch workshop",
    past: "Đã tổ chức",
    emptyUpcoming: "Chưa có workshop mới được công bố.",
    emptyUpcomingBody: "Lịch mới sẽ được đăng ở đây.",
    emptyPast: "Chưa có workshop đã tổ chức.",
    emptyPastBody: "Workshop sẽ hiện ở đây sau khi kết thúc.",
    details: "Xem chi tiết",
    fallback: "Nội dung này hiện chỉ có bằng tiếng Anh.",
    status: { upcoming: "Sắp diễn ra", ongoing: "Đang diễn ra", completed: "Đã diễn ra" },
    homeEyebrow: "Workshop · Học cùng nhau",
    homeTitle: "Từ quan sát đến thực hành.",
    homeCta: "Xem tất cả workshop",
    count: (n) => `${n} buổi`,
    month: (month) => `Th ${month}`,
    loading: "Đang tải workshop…",
    unavailable: "Chưa tải được danh sách workshop",
    detailUnavailable: "Chưa tải được workshop này",
    errorBody: "Vui lòng thử lại.",
    retry: "Thử lại",
    back: "Quay lại",
    date: "Thời gian",
    statusLabel: "Trạng thái",
    facts: "Thông tin workshop",
    register: "Đăng ký workshop",
    readOriginal: "Đọc bản gốc",
  },
  en: {
    title: "Workshops",
    intro: "Meet, observe and practise Natural Farming in its local context.",
    upcoming: "Workshop schedule",
    past: "Past workshops",
    emptyUpcoming: "No new workshop has been announced yet.",
    emptyUpcomingBody: "New dates will be posted here.",
    emptyPast: "No past workshop is available yet.",
    emptyPastBody: "Workshops appear here once they have ended.",
    details: "View details",
    fallback: "This content is currently available in Vietnamese only.",
    status: { upcoming: "Upcoming", ongoing: "Ongoing", completed: "Completed" },
    homeEyebrow: "Workshops · Learn together",
    homeTitle: "From observation to practice.",
    homeCta: "View all workshops",
    count: (n) => `${n} ${n === 1 ? "workshop" : "workshops"}`,
    month: (month) => MONTHS[month - 1],
    loading: "Loading workshops…",
    unavailable: "Unable to load workshops",
    detailUnavailable: "Unable to load this workshop",
    errorBody: "Please try again.",
    retry: "Try again",
    back: "Back",
    date: "Date and time",
    statusLabel: "Status",
    facts: "Workshop details",
    register: "Register for workshop",
    readOriginal: "Read the original",
  },
};
