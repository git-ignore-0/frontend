"use client";

import { Button } from "@mantine/core";
import { useState } from "react";
import { AppShell } from "../../shared/AppShell";
import { CommerceFooter, type CommerceFooterProps } from "../../shared/CommerceFooter";
import { CommerceHeader, type HeaderLocale } from "../../shared/CommerceHeader";
import { NotificationCard, type NotificationTone } from "../../shared/NotificationCard";
import { PageContainer } from "../../shared/PageContainer";
import { ToastRegion } from "../../shared/ToastRegion";
import { HEADER_PROPS, NAV_ITEMS, noop } from "../fixtures";
import { nfvTokens } from "../../theme/tokens";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./ShellPreview.module.css";

const FOOTER: CommerceFooterProps = {
  brand: <strong>NFV</strong>,
  title: "Natural Farming Vietnam",
  description: "Nông nghiệp tự nhiên, từ nông trại đến bàn ăn của bạn.",
  contact: {
    title: "Liên hệ",
    items: [
      { label: "Email", value: "hello@example.com", href: "mailto:hello@example.com" },
      { label: "Điện thoại", value: "0900 000 000", href: "tel:0900000000" },
    ],
    socials: [
      {
        id: "facebook",
        label: "Facebook",
        href: "https://facebook.example.com/",
        external: true,
        ariaLabel: "Facebook (mở trong tab mới)",
      },
      {
        id: "youtube",
        label: "YouTube",
        href: "https://youtube.example.com/",
        external: true,
        ariaLabel: "YouTube (mở trong tab mới)",
      },
    ],
    note: "Chúng tôi trả lời trong ngày làm việc.",
  },
  links: [...NAV_ITEMS.slice(1), { id: "privacy", label: "Chính sách quyền riêng tư", href: "/" }],
  legal: "© 2026 Natural Farming Vietnam.",
  closing: "Trồng trọt thuận tự nhiên.",
  labels: { links: "Liên kết cuối trang", socials: "Mạng xã hội" },
};

const { wide, medium, narrow } = nfvTokens.layout;
const LAYOUT_NOTE = `Nội dung rộng tối đa ${wide.content}px, lề ${wide.gutter}px, ${medium.gutter}px hoặc ${narrow.gutter}px theo bề rộng khung. Trang ngắn thì chân trang vẫn nằm ở cuối màn hình.`;
const SUCCESS = "Đã lưu địa chỉ giao hàng";
const ERROR = "Không thể lưu. Vui lòng thử lại.";
const TOASTS: Record<NotificationTone, string> = { success: SUCCESS, error: ERROR };

function Shell() {
  const [locale, setLocale] = useState<HeaderLocale>("vi");
  return (
    <AppShell
      // The preview page is already a `main`.
      contentAs="div"
      header={
        <CommerceHeader
          {...HEADER_PROPS}
          // The app's wording; the 1b preview keeps the shorter names.
          labels={{ ...HEADER_PROPS.labels, cart: "Mở giỏ hàng", close: "Đóng menu" }}
          active="store"
          accountActive={false}
          cartCount={2}
          locale={locale}
          onLocaleChange={setLocale}
        />
      }
      footer={<CommerceFooter {...FOOTER} />}
    >
      <PageContainer spacing="page">
        <div className={classes.content}>
          <h4 className={classes.title}>Nội dung trang mẫu</h4>
          <p className={classes.text}>{LAYOUT_NOTE}</p>
          <div className={classes.toasts}>
            {(["success", "error"] as const).map((tone) => (
              <NotificationCard
                key={tone}
                tone={tone}
                message={TOASTS[tone]}
                closeLabel="Đóng thông báo"
                onClose={noop}
              />
            ))}
          </div>
        </div>
      </PageContainer>
    </AppShell>
  );
}

/** One real region, to check where a toast appears on the actual screen. */
function ToastDemo() {
  const [toast, setToast] = useState<{ tone: NotificationTone; sequence: number; open: boolean }>({
    tone: "error",
    sequence: 0,
    open: false,
  });
  const next: NotificationTone = toast.tone === "success" ? "error" : "success";
  return (
    <>
      {/* The section stretches its children; the wrapper lets the button size to its label. */}
      <div>
        <Button onClick={() => setToast({ tone: next, sequence: toast.sequence + 1, open: true })}>
          {next === "success" ? "Hiện toast thành công" : "Hiện toast lỗi"}
        </Button>
      </div>
      <ToastRegion
        message={toast.open ? TOASTS[toast.tone] : ""}
        tone={toast.tone}
        sequence={toast.sequence}
        closeLabel="Đóng thông báo"
        onClose={() => setToast({ ...toast, open: false })}
      />
    </>
  );
}

export function ShellPreview() {
  return (
    <>
      <ToastDemo />
      <PreviewFrame title="App shell, Wide" figmaNode="không có" width="wide">
        <Shell />
      </PreviewFrame>
      <PreviewFrame title="App shell, Medium" figmaNode="không có" width={1024}>
        <Shell />
      </PreviewFrame>
      <PreviewFrame title="App shell, Narrow" figmaNode="không có" width="narrow">
        <Shell />
      </PreviewFrame>
    </>
  );
}
