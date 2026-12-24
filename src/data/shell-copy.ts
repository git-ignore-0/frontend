import type { Locale } from "@/types";
import type { CommerceFooterProps } from "@/ui/shared/CommerceFooter";
import type { CommerceHeaderProps } from "@/ui/shared/CommerceHeader";

/** Accessible names of the app shell. The footer's visible text is `FOOTER_COPY`. */
export const SHELL_COPY: Record<
  Locale,
  {
    header: CommerceHeaderProps["labels"];
    footer: CommerceFooterProps["labels"];
    closeNotification: string;
  }
> = {
  vi: {
    header: {
      cart: "Mở giỏ hàng",
      account: "Tài khoản",
      navigation: "Điều hướng chính",
      openMenu: "Mở menu",
      menu: "Menu",
      close: "Đóng menu",
      language: "Ngôn ngữ",
    },
    footer: { links: "Liên kết cuối trang", socials: "Mạng xã hội" },
    closeNotification: "Đóng thông báo",
  },
  en: {
    header: {
      cart: "Open cart",
      account: "Account",
      navigation: "Main navigation",
      openMenu: "Open menu",
      menu: "Menu",
      close: "Close menu",
      language: "Language",
    },
    footer: { links: "Footer navigation", socials: "Social media" },
    closeNotification: "Close notification",
  },
};
