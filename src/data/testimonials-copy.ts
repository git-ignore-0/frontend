import type { Locale } from "@/types";

/** The page, the floating button with its drawer, and the dialog of a story. */
export const TESTIMONIALS_COPY: Record<
  Locale,
  {
    launcher: string;
    drawerTitle: string;
    drawerDescription: string;
    closeDrawer: string;
    viewAll: string;
    back: string;
    pageTitle: string;
    pageIntro: string;
    filtersLabel: string;
    filterAll: string;
    filterCustomer: string;
    filterFarmer: string;
    count: (count: number) => string;
    listLabel: string;
    tagCustomer: string;
    tagFarmer: string;
    readStory: string;
    /** Names the control; it holds the whole of `readStory`. */
    openStory: string;
    imageAlt: string;
    loading: string;
    loadingMore: string;
    moreError: string;
    errorTitle: string;
    errorBody: string;
    retry: string;
    emptyTitle: string;
    emptyBody: string;
    detailTitle: string;
    closeDetail: string;
    detailLoading: string;
    detailErrorTitle: string;
  }
> = {
  vi: {
    launcher: "Lời chứng",
    drawerTitle: "Những câu chuyện",
    drawerDescription: "Các câu chuyện nổi bật từ khách hàng và nông dân trong cộng đồng.",
    closeDrawer: "Đóng danh sách câu chuyện cộng đồng",
    viewAll: "Xem tất cả câu chuyện",
    back: "Trang chủ",
    pageTitle: "Câu chuyện từ nông trại và bàn ăn",
    pageIntro:
      "Những chia sẻ chân thật được đội ngũ Natural Farming Vietnam ghi lại từ khách hàng và những người nông dân đồng hành cùng chúng tôi.",
    filtersLabel: "Lọc câu chuyện",
    filterAll: "Tất cả",
    filterCustomer: "Khách hàng",
    filterFarmer: "Nông dân",
    count: (n) => `${n} câu chuyện`,
    listLabel: "Câu chuyện cộng đồng",
    tagCustomer: "Khách hàng",
    tagFarmer: "Nông dân",
    readStory: "Đọc câu chuyện",
    openStory: "Đọc câu chuyện của {name}",
    imageAlt: "Ảnh của {name}",
    loading: "Đang tải câu chuyện...",
    loadingMore: "Đang tải thêm…",
    moreError: "Không tải được thêm câu chuyện.",
    errorTitle: "Chưa tải được câu chuyện",
    errorBody: "Vui lòng thử lại.",
    retry: "Thử lại",
    emptyTitle: "Không tìm thấy câu chuyện",
    emptyBody: "Chúng tôi đang cập nhật thêm nội dung cho mục này.",
    detailTitle: "Câu chuyện cộng đồng",
    closeDetail: "Đóng chi tiết câu chuyện",
    detailLoading: "Đang tải câu chuyện đầy đủ...",
    detailErrorTitle: "Chưa tải được câu chuyện đầy đủ",
  },
  en: {
    launcher: "Stories",
    drawerTitle: "Community stories",
    drawerDescription: "Featured stories from customers and farmers in our community.",
    closeDrawer: "Close community stories",
    viewAll: "View all stories",
    back: "Home",
    pageTitle: "Stories from farms and tables",
    pageIntro:
      "Authentic stories recorded by the Natural Farming Vietnam team from customers and farmers who accompany us.",
    filtersLabel: "Filter stories",
    filterAll: "All",
    filterCustomer: "Customers",
    filterFarmer: "Farmers",
    count: (n) => `${n} ${n === 1 ? "story" : "stories"}`,
    listLabel: "Community stories",
    tagCustomer: "Customer",
    tagFarmer: "Farmer",
    readStory: "Read story",
    openStory: "Read story from {name}",
    imageAlt: "Portrait of {name}",
    loading: "Loading stories...",
    loadingMore: "Loading more…",
    moreError: "Could not load more stories.",
    errorTitle: "Unable to load the stories",
    errorBody: "Please try again.",
    retry: "Try again",
    emptyTitle: "No stories found",
    emptyBody: "We are adding more content to this section.",
    detailTitle: "Community story",
    closeDetail: "Close story details",
    detailLoading: "Loading the full story...",
    detailErrorTitle: "Unable to load the full story",
  },
};
