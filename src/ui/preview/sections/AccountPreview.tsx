"use client";

import { useState } from "react";
import { AccountNavigation, type AccountNavItem } from "../../commerce/account/AccountNavigation";
import { AddressCard } from "../../commerce/account/AddressCard";
import { ReferralCard } from "../../commerce/account/ReferralCard";
import { RewardCard } from "../../commerce/account/RewardCard";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./AccountPreview.module.css";

const ITEMS: AccountNavItem[] = [
  { id: "orders", label: "Đơn hàng", icon: "orders" },
  { id: "profile", label: "Hồ sơ cá nhân", icon: "profile" },
  { id: "address", label: "Địa chỉ", icon: "address" },
  { id: "csa", label: "CSA của tôi", icon: "csa" },
  { id: "rewards", label: "Điểm thưởng", icon: "rewards" },
  { id: "redeem", label: "Đổi quà", icon: "redeem" },
  { id: "referral", label: "Giới thiệu bạn bè", icon: "referral" },
];

function Navigation({ variant }: { variant: "sidebar" | "hub" }) {
  const [activeId, setActiveId] = useState("csa");
  return (
    <AccountNavigation
      title="Tài khoản"
      items={ITEMS}
      activeId={activeId}
      variant={variant}
      onSelect={setActiveId}
      logout={{ label: "Đăng xuất", onLogout: () => {} }}
    />
  );
}

function Addresses() {
  const labels = {
    title: "Địa chỉ giao hàng",
    emptyText: "Chưa có địa chỉ giao hàng.",
    editLabel: "Chỉnh sửa",
    addLabel: "Thêm địa chỉ",
  };
  return (
    <>
      <AddressCard
        address={{
          recipient: "Nguyễn Văn An",
          phone: "090 ••• ••••",
          lines: ["Số nhà, tên đường, phường, Hà Nội"],
        }}
        labels={labels}
        onEdit={() => {}}
        onAdd={() => {}}
      />
      <AddressCard labels={labels} onEdit={() => {}} onAdd={() => {}} />
    </>
  );
}

function Rewards() {
  const reward = {
    title: "Quà tặng NFV",
    pointsValue: "100",
    pointsUnit: "điểm",
    imageFallbackLabel: "Ảnh quà tặng",
    redeemLabel: "Đổi quà",
    insufficientLabel: "Chưa đủ điểm",
    onRedeem: () => {},
  };
  return (
    <div className={classes.grid}>
      <RewardCard {...reward} available eligibilityText="Đủ điểm để đổi" />
      <RewardCard {...reward} available={false} eligibilityText="Còn thiếu 50 điểm" />
      <RewardCard
        {...reward}
        title="Giỏ rau củ hữu cơ theo mùa kèm trứng gà thả vườn của nông trại"
        imageSrc="/ui-preview/gallery-1.jpg"
        available
        eligibilityText="Đủ điểm để đổi"
      />
      <RewardCard
        {...reward}
        title="Rau thơm"
        imageSrc="/ui-preview/gallery-2.jpg"
        available={false}
        eligibilityText="Còn thiếu 50 điểm"
      />
    </div>
  );
}

function Referrals() {
  const referral = {
    title: "Giới thiệu bạn bè",
    codeLabel: "Mã giới thiệu",
    noCodeText: "Chưa có mã giới thiệu để chia sẻ.",
    copyLabel: "Sao chép",
    shareLabel: "Chia sẻ",
    pointsLabel: "Điểm thưởng",
    pointsValue: "150",
    onCopy: () => {},
    onShare: () => {},
  };
  return (
    <>
      <ReferralCard {...referral} code="NFV-ABC123" />
      <ReferralCard {...referral} />
    </>
  );
}

export function AccountPreview() {
  return (
    <>
      <PreviewFrame title="AccountNavigation · Desktop" figmaNode="8:505" width={320}>
        <div className={classes.stack}>
          <Navigation variant="sidebar" />
        </div>
      </PreviewFrame>

      <PreviewFrame title="AccountNavigation · MobileHub" figmaNode="8:505" width="narrow">
        <div className={classes.stack}>
          <Navigation variant="hub" />
        </div>
      </PreviewFrame>

      <PreviewFrame title="AddressCard" figmaNode="7:255" width={768}>
        <div className={classes.pair}>
          <Addresses />
        </div>
      </PreviewFrame>

      <PreviewFrame title="AddressCard · Narrow" figmaNode="7:255" width="narrow">
        <div className={classes.stack}>
          <Addresses />
        </div>
      </PreviewFrame>

      <PreviewFrame title="RewardCard" figmaNode="8:812" width={384}>
        <Rewards />
      </PreviewFrame>

      <PreviewFrame title="RewardCard · Narrow" figmaNode="8:812" width="narrow">
        <Rewards />
      </PreviewFrame>

      <PreviewFrame title="ReferralCard" figmaNode="8:861" width={768}>
        <div className={classes.pair}>
          <Referrals />
        </div>
      </PreviewFrame>

      <PreviewFrame title="ReferralCard · Narrow" figmaNode="8:861" width="narrow">
        <div className={classes.stack}>
          <Referrals />
        </div>
      </PreviewFrame>
    </>
  );
}
