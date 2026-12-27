"use client";

import { useState, type ReactNode } from "react";
import { BankTransferPanel } from "../../commerce/checkout/BankTransferPanel";
import { DeliveryDateSelector } from "../../commerce/checkout/DeliveryDateSelector";
import { OrderCard, type OrderCardProps } from "../../commerce/checkout/OrderCard";
import { OrderCardSkeleton } from "../../commerce/checkout/OrderCardSkeleton";
import { OrderSummary } from "../../commerce/checkout/OrderSummary";
import { OrderTimeline } from "../../commerce/checkout/OrderTimeline";
import { ProductRow } from "../../commerce/checkout/ProductRow";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./CheckoutPreview.module.css";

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

function Summaries() {
  const lines = [
    { label: "Tiền hàng", value: "95.000 ₫" },
    { label: "Quyền lợi CSA", value: "−20.000 ₫", tone: "discount" as const },
    { label: "Phí giao hàng", value: "20.000 ₫" },
  ];
  return (
    <>
      <OrderSummary
        title="Tạm tính"
        mode="estimate"
        lines={lines}
        totalLabel="Tổng dự kiến"
        totalValue="95.000 ₫"
        note="Số tiền có thể thay đổi sau khi chốt hàng."
      />
      <OrderSummary
        title="Tổng đơn hàng"
        mode="final"
        lines={lines}
        totalLabel="Tổng thanh toán"
        totalValue="95.000 ₫"
      />
    </>
  );
}

function DateSelector({ invalid }: { invalid?: boolean }) {
  const [value, setValue] = useState("15");
  const stale = invalid && value === "15";
  return (
    <DeliveryDateSelector
      title="Ngày giao hàng"
      groupLabel="Chọn ngày giao hàng"
      dates={[
        { value: "15", label: "T3 · 15/12" },
        { value: "17", label: "T5 · 17/12" },
        { value: "19", label: "T7 · 19/12" },
        { value: "22", label: "T3 · 22/12", disabled: true },
      ]}
      value={value}
      invalid={stale}
      helperText={
        stale
          ? "Ngày đã chọn không còn hợp lệ. Chọn lại ngày giao."
          : "17/12 · Giao kèm CSA, miễn phí"
      }
      onChange={setValue}
    />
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
  { title: "OrderSummary", figmaNode: "7:187", width: 768, layout: "pair", content: <Summaries /> },
  {
    title: "OrderSummary · Narrow",
    figmaNode: "7:187",
    width: "narrow",
    layout: "stack",
    content: <Summaries />,
  },
  {
    title: "DeliveryDateSelector",
    figmaNode: "7:208",
    width: 768,
    layout: "pair",
    content: (
      <>
        <DateSelector />
        <DateSelector invalid />
      </>
    ),
  },
  {
    title: "DeliveryDateSelector · Narrow",
    figmaNode: "7:208",
    width: "narrow",
    layout: "stack",
    content: (
      <>
        <DateSelector />
        <DateSelector invalid />
      </>
    ),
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

export function CheckoutPreview() {
  return (
    <>
      {FRAMES.map(({ title, figmaNode, width, layout, content }) => (
        <PreviewFrame key={title} title={title} figmaNode={figmaNode} width={width} draft>
          <div className={classes[layout]}>{content}</div>
        </PreviewFrame>
      ))}
    </>
  );
}
