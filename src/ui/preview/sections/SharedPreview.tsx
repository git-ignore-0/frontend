"use client";

import { useState, type MouseEvent } from "react";
import {
  CommerceHeader,
  PublicLinks,
  type HeaderLocale,
  type NavId,
  type NavItem,
} from "../../shared/CommerceHeader";
import { BackLink } from "../../shared/BackLink";
import { CartNotification } from "../../shared/CartNotification";
import { CopyActionIcon } from "../../shared/CopyActionIcon";
import { DataState, type DataStateProps } from "../../shared/DataState";
import { OrderStepper, type OrderStepperProps } from "../../shared/OrderStepper";
import { RetryActionIcon } from "../../shared/RetryActionIcon";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./SharedPreview.module.css";

const ITEMS: NavItem[] = [
  { id: "home", label: "Trang chủ", href: "/" },
  { id: "about", label: "Giới thiệu", href: "/about" },
  { id: "workshops", label: "Workshop", href: "/workshops" },
  { id: "csa", label: "CSA", href: "/csa" },
  { id: "tracker", label: "Theo dõi nông trại", href: "/tracker" },
  { id: "store", label: "Cửa hàng", href: "/store" },
];
const LABELS = { cart: "Giỏ hàng", account: "Tài khoản", menu: "Menu", close: "Đóng" };
// The variants of Figma 33:1350, in its order.
const ACTIVE: (NavId | null)[] = [
  "store",
  "account",
  null,
  "home",
  "about",
  "workshops",
  "csa",
  "tracker",
];

// Preview links and actions stay on the page.
const stay = (_id: NavId, event: MouseEvent) => event.preventDefault();
const noop = () => {};

function Headers() {
  const [locale, setLocale] = useState<HeaderLocale>("vi");
  const header = (active: NavId | null, cartCount: number) => (
    <CommerceHeader
      items={ITEMS}
      active={active}
      cartCount={cartCount}
      labels={LABELS}
      onNavigate={stay}
      onCart={noop}
      onAccount={noop}
      locale={locale}
      onLocaleChange={setLocale}
    />
  );
  return (
    <div className={classes.stack}>
      {ACTIVE.map((active) => (
        <div key={active ?? "none"}>
          <span className={classes.caption}>active = {active ?? "none"}</span>
          {header(active, 2)}
        </div>
      ))}
      <div>
        <span className={classes.caption}>giỏ trống</span>
        {header(null, 0)}
      </div>
    </div>
  );
}

const retry = { actionLabel: "Thử lại", onAction: noop };
const loading = "Đang tải…";

// The variants of Figma 8:903, in its order, with its copy.
const DATA_STATES: DataStateProps[] = [
  {
    state: "empty",
    title: "Chưa có dữ liệu",
    description: "Thông tin sẽ hiển thị tại đây khi có dữ liệu.",
  },
  { state: "loading", title: loading },
  {
    state: "error",
    title: "Không thể tải dữ liệu",
    description: "Vui lòng kiểm tra kết nối và thử lại.",
    ...retry,
  },
  { state: "loadingGrid", title: loading },
  { state: "loadingInline", title: loading },
  {
    state: "emptySearch",
    title: "Không tìm thấy kết quả",
    description: "Thử từ khóa khác hoặc thay đổi bộ lọc.",
    actionLabel: "Xóa bộ lọc",
    onAction: noop,
  },
  {
    state: "emptyInline",
    title: "Chưa có dữ liệu",
    description: "Chưa có thông tin trong mục này.",
  },
  {
    state: "errorInline",
    title: "Không thể tải mục này",
    description: "Thử lại để cập nhật thông tin.",
    ...retry,
  },
  {
    state: "auth",
    title: "Bạn chưa đăng nhập",
    description: "Đăng nhập để xem thông tin tài khoản.",
    actionLabel: "Đăng nhập",
    onAction: noop,
  },
  {
    state: "offline",
    title: "Không có kết nối mạng",
    description: "Kiểm tra kết nối Internet rồi thử lại.",
    ...retry,
  },
];

function DataStates() {
  return (
    <div className={classes.cards}>
      {DATA_STATES.map((props) => (
        <div key={props.state} className={classes.card}>
          <span className={classes.caption}>{props.state}</span>
          <DataState {...props} />
        </div>
      ))}
    </div>
  );
}

const CSA_STEPS: OrderStepperProps["labels"] = [
  "Chọn gói",
  "Thông tin",
  "Điều khoản",
  "Thanh toán",
];
const DELIVERY_STEPS: OrderStepperProps["labels"] = ["Đã đặt", "Chuẩn bị", "Đang giao", "Đã giao"];
const STEP_INDEXES = [0, 1, 2, 3] as const;

function Steppers() {
  const stepper = (
    name: string,
    status: OrderStepperProps["status"],
    activeStep: OrderStepperProps["activeStep"],
    labels = CSA_STEPS,
  ) => (
    <div key={name}>
      <span className={classes.caption}>{name}</span>
      <OrderStepper
        labels={labels}
        status={status}
        activeStep={activeStep}
        statusLabels={{ done: "Đã xong", stopped: "Đã dừng" }}
      />
    </div>
  );
  return (
    <div className={classes.stack}>
      {STEP_INDEXES.map((index) => stepper(`Step${index + 1}`, "active", index))}
      {stepper("Done", "done", 3)}
      {STEP_INDEXES.map((index) => stepper(`Stopped${index + 1}`, "stopped", index))}
      <span className={classes.caption}>
        Figma: nền đen là lỗi fallback (Stopped dùng nền trắng)
      </span>
      {stepper("Giao hàng", "active", 2, DELIVERY_STEPS)}
    </div>
  );
}

function Notifications() {
  return (
    <div className={classes.stack}>
      {["Đã thêm vào giỏ hàng", "Đã xóa khỏi giỏ hàng"].map((message) => (
        <CartNotification key={message} message={message} closeLabel="Đóng" onClose={noop} />
      ))}
    </div>
  );
}

function Actions() {
  const [copied, setCopied] = useState(0);
  return (
    <div className={classes.stack}>
      <div className={classes.row}>
        <RetryActionIcon label="Thử lại" onClick={noop} />
        <span className={classes.caption}>Retry · mặc định</span>
        <RetryActionIcon label="Thử lại" loading />
        <span className={classes.caption}>Retry · đang tải</span>
      </div>
      <div className={classes.row}>
        <CopyActionIcon
          label="Sao chép số tài khoản"
          copiedLabel="Đã sao chép"
          value="0123456789"
          onCopied={() => setCopied((count) => count + 1)}
        />
        <span className={classes.caption}>
          Copy · bấm để xem trạng thái đã chép (số lần chép: {copied})
        </span>
      </div>
    </div>
  );
}

const back = (event: MouseEvent) => event.preventDefault();

export function SharedPreview() {
  return (
    <>
      <PreviewFrame title="Header, Desktop" figmaNode="33:1350" width="wide">
        <Headers />
      </PreviewFrame>
      <PreviewFrame title="Header, Mobile" figmaNode="33:1350" width="narrow">
        <Headers />
      </PreviewFrame>
      <PreviewFrame title="Header, menu trong Drawer" figmaNode="33:1350" width="narrow">
        <div className={classes.menu}>
          <PublicLinks items={ITEMS} active="store" variant="menu" onNavigate={stay} />
        </div>
      </PreviewFrame>

      <PreviewFrame title="DataState, Wide" figmaNode="8:903" width="wide">
        <DataStates />
      </PreviewFrame>
      <PreviewFrame title="DataState, Narrow" figmaNode="8:903" width="narrow">
        <DataStates />
      </PreviewFrame>
      <PreviewFrame title="Stepper" figmaNode="8:708" width="narrow">
        <Steppers />
      </PreviewFrame>
      <PreviewFrame title="Notification giỏ hàng" figmaNode="120:5515" width="narrow">
        <Notifications />
      </PreviewFrame>
      <PreviewFrame title="ActionIcon Retry, Copy" figmaNode="145:4473 · 169:7509" width="narrow">
        <Actions />
      </PreviewFrame>
      <PreviewFrame title="BackLink" figmaNode="169:7514" width="narrow">
        <BackLink label="Tài khoản" href="/account" onClick={back} />
      </PreviewFrame>
    </>
  );
}
