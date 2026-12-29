import { createElement, type MouseEvent } from "react";
import type { CommerceHeaderProps } from "../shared/CommerceHeader";
import type { LinkItem } from "../shared/links";
import { BrandPlaceholder } from "./BrandPlaceholder";

// Preview links and actions stay on the page.
export const stay = (_id: string, event: MouseEvent) => event.preventDefault();
export const noop = () => {};

export const NAV_ITEMS: LinkItem[] = [
  { id: "home", label: "Trang chủ", href: "/" },
  { id: "about", label: "Giới thiệu", href: "/about" },
  { id: "workshops", label: "Workshop", href: "/workshops" },
  { id: "csa", label: "CSA", href: "/csa" },
  { id: "tracker", label: "Theo dõi nông trại", href: "/tracker" },
  { id: "store", label: "Cửa hàng", href: "/store" },
  {
    id: "forum",
    label: "Diễn đàn",
    href: "https://forum.example.com/",
    external: true,
    ariaLabel: "Diễn đàn (mở trong tab mới)",
  },
];

/** The header props every preview shares. */
export const HEADER_PROPS = {
  brand: createElement(BrandPlaceholder),
  items: NAV_ITEMS,
  labels: {
    cart: "Giỏ hàng",
    account: "Tài khoản",
    navigation: "Điều hướng chính",
    openMenu: "Mở menu",
    menu: "Menu",
    close: "Đóng",
    language: "Ngôn ngữ",
  },
  onNavigate: stay,
  onCart: noop,
  onAccount: noop,
} satisfies Partial<CommerceHeaderProps>;
