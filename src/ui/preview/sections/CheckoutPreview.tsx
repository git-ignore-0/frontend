"use client";

import type { ReactNode } from "react";
import { BankTransferPanel } from "../../commerce/checkout/BankTransferPanel";
import { OrderCard, type OrderCardProps } from "../../commerce/checkout/OrderCard";
import { OrderCardSkeleton } from "../../commerce/checkout/OrderCardSkeleton";
import { OrderTimeline } from "../../commerce/checkout/OrderTimeline";
import { ProductRow } from "../../commerce/checkout/ProductRow";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./CheckoutPreview.module.css";
import { CheckoutScreen, type CheckoutCase } from "./CheckoutScreens";

const GREENS = "/ui-preview/gallery-1.jpg";
const TOMATOES = "/ui-preview/gallery-2.jpg";

function ProductRows() {
  const row = { name: "Cải xanh", imageSrc: GREENS, amountText: "40.000 ₫" };
  return (
    <>
      <ProductRow {...row} quantityText="2 × 500 g" />
      <ProductRow
        {...row}
        quantityText="1 × 500 g"
        amountText="20.000 ₫"
        adjusted={{ orderedText: "Lúc đặt: 2 × 500 g", previousAmountText: "40.000 ₫" }}
      />
      <ProductRow
        name="Cà chua bi trồng theo phương pháp tự nhiên của nông trại, thu hoạch buổi sáng"
        quantityText="1 kg × 35.000 ₫/kg"
        amountText="35.000 ₫"
      />
    </>
  );
}

const ORDER: Omit<OrderCardProps, "statusTone" | "statusLabel" | "totalLabel"> = {
  code: "NFV-261210",
  placedText: "Đặt ngày 10/12/2026",
  deliveryText: "Ngày giao hàng: 12/12/2026",
  items: [
    { name: "Cải xanh", imageSrc: GREENS, quantityText: "2 × 500 g" },
    { name: "Cà chua", imageSrc: TOMATOES, quantityText: "1 kg × 35.000 ₫/kg" },
  ],
  totalText: "95.000 ₫",
  href: "#order",
  onOpen: (event) => event.preventDefault(),
};

function Orders() {
  return (
    <>
      <OrderCard
        {...ORDER}
        statusTone="warning"
        statusLabel="Chờ xác nhận"
        totalLabel="Tạm tính tổng"
      />
      <OrderCard
        {...ORDER}
        statusTone="success"
        statusLabel="Hoàn thành"
        note="Chờ xác nhận trả hàng"
        totalLabel="Tổng đơn hàng"
        moreText="+3 sản phẩm khác"
      />
      <OrderCard
        {...ORDER}
        statusTone="neutral"
        statusLabel="Đã hủy"
        totalLabel="Giá trị đơn đã hủy"
        items={ORDER.items.slice(0, 1)}
      />
      <OrderCardSkeleton />
    </>
  );
}

function Timelines() {
  return (
    <>
      <OrderTimeline
        label="Lịch sử đơn hàng"
        events={[
          { label: "Đã nhận tiền", timeText: "12/12/2026 · 11:00" },
          { label: "Đã giao", timeText: "12/12/2026 · 10:30" },
          { label: "Đang giao", timeText: "12/12/2026 · 08:30" },
          { label: "Đã chốt số lượng", timeText: "11/12/2026 · 16:00" },
          { label: "Đã xác nhận", timeText: "10/12/2026 · 14:20" },
          { label: "Đã đặt", timeText: "10/12/2026 · 09:15" },
        ]}
      />
      <OrderTimeline
        label="Lịch sử đơn đã hủy"
        events={[
          { label: "Đã hủy", timeText: "01/12/2026 · 08:45", tone: "cancelled" },
          { label: "Đã đặt", timeText: "01/12/2026 · 08:15" },
        ]}
      />
    </>
  );
}

function Transfer({ available }: { available: boolean }) {
  return (
    <BankTransferPanel
      available={available}
      bankName="Ngân hàng Thương mại Cổ phần (mẫu)"
      accountNumber="123456789012"
      accountName="NATURAL FARMING VIETNAM (mẫu)"
      transferNote="NFV-CSA"
      amountText="1.200.000 ₫"
      labels={{
        title: "Thông tin chuyển khoản",
        unavailable: "QR chưa khả dụng",
        qrAlt: "Mã QR chuyển khoản",
        qrPlaceholder: "VietQR",
        bank: "Ngân hàng",
        accountNumber: "Số tài khoản",
        accountName: "Chủ tài khoản",
        transferNote: "Nội dung",
        amount: "Số tiền",
        copyAccountNumber: "Sao chép số tài khoản",
        copiedAccountNumber: "Đã sao chép số tài khoản",
        copyTransferNote: "Sao chép nội dung",
        copiedTransferNote: "Đã sao chép nội dung",
      }}
    />
  );
}

// Wide is 768 or more: narrower frames would answer the `nfv` container query.
const FRAMES: {
  title: string;
  figmaNode: string;
  width: number | "narrow";
  layout: "stack" | "pair" | "triple";
  content: ReactNode;
}[] = [
  {
    title: "ProductRow",
    figmaNode: "7:107",
    width: 420,
    layout: "stack",
    content: <ProductRows />,
  },
  {
    title: "ProductRow · Narrow",
    figmaNode: "7:107",
    width: "narrow",
    layout: "stack",
    content: <ProductRows />,
  },
  {
    title: "OrderCard, OrderCardSkeleton",
    figmaNode: "7:242, 185:253",
    width: 1120,
    layout: "triple",
    content: <Orders />,
  },
  {
    title: "OrderCard, OrderCardSkeleton · Narrow",
    figmaNode: "7:242, 185:253",
    width: "narrow",
    layout: "stack",
    content: <Orders />,
  },
  {
    title: "OrderTimeline",
    figmaNode: "8:590",
    width: 768,
    layout: "pair",
    content: <Timelines />,
  },
  {
    title: "OrderTimeline · Narrow",
    figmaNode: "8:590",
    width: "narrow",
    layout: "stack",
    content: <Timelines />,
  },
  {
    title: "BankTransferPanel · ReadyWide, Unavailable",
    figmaNode: "7:414",
    width: 900,
    layout: "pair",
    content: (
      <>
        <Transfer available />
        <Transfer available={false} />
      </>
    ),
  },
  {
    title: "BankTransferPanel · ReadyNarrow, Unavailable",
    figmaNode: "7:414",
    width: "narrow",
    layout: "stack",
    content: (
      <>
        <Transfer available />
        <Transfer available={false} />
      </>
    ),
  },
];

const SCREENS: { title: string; figmaNode: string; kind: CheckoutCase }[] = [
  { title: "Checkout · Đã đăng nhập", figmaNode: "289:16239", kind: "member" },
  { title: "Checkout · Khách vãng lai", figmaNode: "289:16546", kind: "guest" },
  { title: "Checkout · Khách điền thiếu", figmaNode: "không vẽ", kind: "guestMissing" },
  { title: "Checkout · Dùng một phần điểm CSA", figmaNode: "289:16911", kind: "csa" },
  { title: "Checkout · CSA giao kèm miễn phí", figmaNode: "289:17232", kind: "companion" },
  { title: "Checkout · Ngày không còn hợp lệ", figmaNode: "289:17555", kind: "invalid" },
];

export function CheckoutPreview() {
  return (
    <>
      {SCREENS.flatMap(({ title, figmaNode, kind }) =>
        ([1136, "narrow"] as const).map((width) => (
          <PreviewFrame
            key={`${kind}-${width}`}
            title={width === "narrow" ? `${title} · Narrow` : title}
            figmaNode={figmaNode}
            width={width}
            draft
          >
            <CheckoutScreen kind={kind} />
          </PreviewFrame>
        )),
      )}
      {FRAMES.map(({ title, figmaNode, width, layout, content }) => (
        <PreviewFrame key={title} title={title} figmaNode={figmaNode} width={width} draft>
          <div className={classes[layout]}>{content}</div>
        </PreviewFrame>
      ))}
    </>
  );
}
