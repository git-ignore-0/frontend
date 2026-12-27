"use client";

import { Button } from "@mantine/core";
import { useState, type FormEvent, type MouseEvent } from "react";
import { AccountFrame } from "../../commerce/account/AccountFrame";
import { AccountNavigation, type AccountNavIcon } from "../../commerce/account/AccountNavigation";
import { AddressDetails } from "../../commerce/account/AddressDetails";
import { AddressForm } from "../../commerce/account/AddressForm";
import { BenefitInfoRow } from "../../commerce/account/BenefitInfoRow";
import { BenefitList, BenefitRow } from "../../commerce/account/BenefitList";
import { GiftItem, GiftSummary } from "../../commerce/account/GiftItem";
import { PointsBalance } from "../../commerce/account/PointsBalance";
import { ProfileDetails } from "../../commerce/account/ProfileDetails";
import {
  ReferralConditions,
  ReferralProgram,
  ReferralSteps,
} from "../../commerce/account/ReferralProgram";
import { ReferrerForm, ReferrerSection } from "../../commerce/account/ReferrerForm";
import { DataState } from "../../shared/DataState";
import { ListFooter } from "../../shared/ListFooter";
import { SectionHeading } from "../../shared/SectionHeading";
import { StatusBadge } from "../../shared/StatusBadge";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./AccountPreview.module.css";

const PAGES: [AccountNavIcon, string][] = [
  ["orders", "Đơn hàng"],
  ["profile", "Hồ sơ cá nhân"],
  ["address", "Địa chỉ"],
  ["csa", "CSA của tôi"],
  ["rewards", "Điểm thưởng"],
  ["redeem", "Đổi quà"],
  ["referral", "Giới thiệu bạn bè"],
];

function useNavigation(onSelected?: () => void) {
  const [activeId, setActiveId] = useState("csa");
  return {
    title: "Tài khoản",
    items: PAGES.map(([icon, label]) => ({ id: icon, label, href: `#${icon}`, icon })),
    activeId,
    onSelect: (id: string, event: MouseEvent) => {
      event.preventDefault();
      setActiveId(id);
      onSelected?.();
    },
    logout: { label: "Đăng xuất", action: "", fields: {} },
  };
}

/** The logout forms have nowhere to post to here. */
const stay = (event: FormEvent) => event.preventDefault();

function Navigation({ variant }: { variant: "sidebar" | "hub" }) {
  return (
    <div className={classes.stack} onSubmit={stay}>
      <AccountNavigation {...useNavigation()} variant={variant} />
    </div>
  );
}

function Frame({ initialHubOpen }: { initialHubOpen: boolean }) {
  const [hubOpen, setHubOpen] = useState(initialHubOpen);
  const navigation = useNavigation(() => setHubOpen(false));
  const { label = "" } = navigation.items.find(({ id }) => id === navigation.activeId) ?? {};
  return (
    <div onSubmit={stay}>
      <AccountFrame
        title="Tài khoản"
        navigation={navigation}
        hubOpen={hubOpen}
        back={{
          label: "Tài khoản",
          href: "#account",
          onClick: (event) => {
            event.preventDefault();
            setHubOpen(true);
          },
        }}
        contentLabel={label}
      >
        <DataState state="empty" title={label} description="Nội dung của mục đang mở." />
      </AccountFrame>
    </div>
  );
}

const FRAMES = [
  { name: "Wide", width: "wide" },
  { name: "Medium", width: 1024 },
  { name: "Narrow", width: "narrow" },
] as const;

const EDIT = (
  <Button variant="outline" miw={100}>
    Chỉnh sửa
  </Button>
);

function Profile() {
  return (
    <div>
      <SectionHeading title="Hồ sơ cá nhân" action={EDIT} />
      <ProfileDetails
        items={[
          { label: "Họ và tên", value: "Nguyễn Văn An" },
          { label: "Số điện thoại", value: "090 123 4567" },
          { label: "Ngày sinh", value: "12/05/1995" },
          { label: "Email đăng nhập", value: "Chưa có email", missing: true },
        ]}
      />
    </div>
  );
}

function SavedAddress({ warning }: { warning?: string }) {
  return (
    <div>
      <SectionHeading title="Địa chỉ" action={EDIT} />
      <AddressDetails
        recipient="Nguyễn Văn An"
        phone="090 123 4567"
        address="24 đường Nguyễn Trãi, phường Thanh Xuân, Hà Nội"
        warning={warning}
      />
    </div>
  );
}

const PROVINCES = [
  { code: "01", name: "Hà Nội", wards: [{ code: "11", name: "Phường Thanh Xuân" }] },
  { code: "66", name: "Đắk Lắk", wards: [{ code: "22015", name: "Phường Tuy Hoà" }] },
];

function EditAddress({ state }: { state?: "areasError" | "saveError" | "busy" }) {
  const [value, setValue] = useState({
    provinceCode: "01",
    wardCode: "11",
    address: "24 đường Nguyễn Trãi",
  });
  return (
    <div>
      <SectionHeading title="Chỉnh sửa địa chỉ" />
      <AddressForm
        value={value}
        provinces={PROVINCES}
        wards={PROVINCES.find(({ code }) => code === value.provinceCode)?.wards ?? []}
        labels={{
          province: "Tỉnh / thành phố *",
          provincePlaceholder: "Chọn tỉnh/thành phố",
          ward: "Xã / phường *",
          wardPlaceholder: "Chọn xã/phường",
          provinceFirst: "Chọn tỉnh/thành phố trước",
          address: "Địa chỉ cụ thể *",
          addressPlaceholder: "Số nhà, ngõ/ngách, đường, thôn/xóm",
          loadingAreas: "Đang tải khu vực hỗ trợ...",
          areasError: "Không tải được khu vực giao hàng.",
          retryAreas: "Thử lại",
          noMatch: "Không tìm thấy khu vực phù hợp",
          save: "Lưu địa chỉ",
          cancel: "Hủy",
        }}
        areasError={state === "areasError"}
        busy={state === "busy"}
        canSave
        message={state === "saveError" ? "Không thể lưu địa chỉ." : undefined}
        onChange={(change) => setValue((current) => ({ ...current, ...change }))}
        onRetryAreas={() => {}}
        onSubmit={() => {}}
        onCancel={() => {}}
      />
    </div>
  );
}

function Gifts() {
  const gift = { redeemLabel: "Đổi quà", available: true, onRedeem: () => {} };
  const short = { ...gift, available: false, shortText: "Thiếu 150 điểm" };
  return (
    <>
      <BenefitList
        layout="cards"
        title="Danh sách quà"
        items={
          <>
            <GiftItem {...gift} title="Quà tặng nông trại" points="100 điểm" />
            <GiftItem {...short} title="Combo nông sản" points="500 điểm" />
            <GiftItem
              {...gift}
              title="Giỏ rau củ hữu cơ theo mùa kèm trứng gà thả vườn của nông trại"
              points="300 điểm"
              imageSrc="/ui-preview/gallery-1.jpg"
            />
          </>
        }
      />
      <GiftSummary title="Quà tặng nông trại" points="100 điểm" />
      <BenefitInfoRow label="Điểm còn lại sau khi đổi" value="250 điểm" />
    </>
  );
}

function Referrals() {
  const [code, setCode] = useState("nfvabc2345");
  const program = {
    title: "Mời bạn bè, nhận điểm thưởng",
    rewards: [
      { points: "100 điểm", description: "cho mỗi lượt giới thiệu thành công" },
      {
        points: "+50 điểm",
        description: "khi người bạn giới thiệu đặt đơn thứ hai trong vòng 60 ngày",
      },
    ],
    codeLabel: "Mã giới thiệu của bạn",
    noCodeText: "Chưa có mã giới thiệu",
    copyLabel: "Sao chép",
    shareLabel: "Chia sẻ",
    onCopy: () => {},
    onShare: () => {},
  };
  const form = {
    value: code,
    format: (value: string) => value.trim().toUpperCase(),
    labels: { code: "Nhập mã giới thiệu", submit: "Xác nhận mã" },
    onChange: setCode,
    onSubmit: () => {},
  };
  return (
    <>
      <ReferralProgram {...program} code="NFVABC2345" />
      <ReferralProgram {...program} />
      <ReferrerSection title="Nhập mã người giới thiệu">
        <ReferrerForm {...form} valid />
      </ReferrerSection>
      <ReferrerSection title="Nhập mã người giới thiệu">
        <ReferrerForm {...form} valid error="Bạn không thể dùng mã giới thiệu của chính mình." />
      </ReferrerSection>
      <ReferralSteps
        title="Chương trình hoạt động thế nào?"
        description="Ba bước đơn giản từ chia sẻ đến nhận điểm."
        steps={[
          {
            title: "Chia sẻ mã mời",
            description: "Gửi mã mời cá nhân cho người bạn tin tưởng.",
          },
          {
            title: "Bạn của bạn đặt đơn đầu tiên",
            description:
              "Bạn của bạn tạo tài khoản bằng mã mời và hoàn tất đơn hàng đầu tiên đủ điều kiện.",
          },
        ]}
      />
      <ReferralConditions
        title="Điều kiện nhận điểm"
        conditions={[
          "Người được giới thiệu phải là khách hàng mới, chưa có trong hệ thống.",
          "Mỗi người được nhận thưởng tối đa 10 lượt giới thiệu thành công mỗi tháng.",
        ]}
      />
    </>
  );
}

function PointsHistory() {
  const labels = {
    loading: "Đang tải thêm…",
    error: "Không tải được thêm dữ liệu.",
    retry: "Thử lại",
  };
  return (
    <div className={classes.stack}>
      <PointsBalance label="Điểm hiện có" value="1.250" unit="điểm" />
      <BenefitList
        title="Lịch sử điểm"
        items={
          <>
            <BenefitRow
              title="Đơn hàng NFV-1024"
              meta="12/12/2026"
              amount="+120 điểm"
              amountTone="gain"
            />
            <BenefitRow title="Đổi quà: Trà thảo mộc" meta="01/12/2026" amount="−100 điểm" />
            <BenefitRow
              title="Đổi quà: Giỏ rau củ hữu cơ theo mùa kèm trứng gà thả vườn của nông trại"
              meta="20/11/2026"
              amount="−300 điểm"
              badge={
                <StatusBadge tone="success" compact>
                  Hoàn thành
                </StatusBadge>
              }
            />
          </>
        }
        footer={<ListFooter state="loading" labels={labels} onRetry={() => {}} />}
      />
      <ListFooter state="error" labels={labels} onRetry={() => {}} />
    </div>
  );
}

export function AccountPreview() {
  return (
    <>
      <PreviewFrame title="AccountNavigation · Desktop" figmaNode="8:505" width={320}>
        <Navigation variant="sidebar" />
      </PreviewFrame>

      <PreviewFrame title="AccountNavigation · MobileHub" figmaNode="8:505" width="narrow">
        <Navigation variant="hub" />
      </PreviewFrame>

      {FRAMES.flatMap(({ name, width }) => [
        <PreviewFrame
          key={`${name} tab`}
          title={`AccountFrame · ${name} · tab`}
          figmaNode={width === "narrow" ? "149:4619" : "149:4496"}
          width={width}
        >
          <Frame initialHubOpen={false} />
        </PreviewFrame>,
        <PreviewFrame
          key={`${name} hub`}
          title={`AccountFrame · ${name} · hub`}
          figmaNode={width === "wide" ? "149:4496" : "33:1829"}
          width={width}
        >
          <Frame initialHubOpen />
        </PreviewFrame>,
      ])}

      <PreviewFrame title="Profile · Wide" figmaNode="149:4502" width={1032}>
        <div className={classes.stack}>
          <Profile />
        </div>
      </PreviewFrame>

      <PreviewFrame title="Profile · Narrow" figmaNode="149:4621" width="narrow">
        <div className={classes.stack}>
          <Profile />
        </div>
      </PreviewFrame>

      <PreviewFrame title="Address · Wide" figmaNode="149:5195" width={1032}>
        <div className={classes.stack}>
          <SavedAddress />
          <EditAddress />
        </div>
      </PreviewFrame>

      <PreviewFrame title="Address · Narrow" figmaNode="149:5416" width="narrow">
        <div className={classes.stack}>
          <SavedAddress warning="Khu vực này hiện không còn được hỗ trợ. Vui lòng cập nhật địa chỉ." />
          <EditAddress />
          <EditAddress state="areasError" />
          <EditAddress state="saveError" />
          <EditAddress state="busy" />
        </div>
      </PreviewFrame>

      <PreviewFrame
        title="Points history · Wide"
        figmaNode="378:262 · 386:281 · 386:279"
        width={1032}
      >
        <PointsHistory />
      </PreviewFrame>

      <PreviewFrame title="Points history · Narrow" figmaNode="378:262 · 386:281" width="narrow">
        <PointsHistory />
      </PreviewFrame>

      <PreviewFrame title="Gifts · Wide" figmaNode="396:318 · 378:307" width={1032}>
        <Gifts />
      </PreviewFrame>

      <PreviewFrame title="Gifts · Narrow" figmaNode="396:318 · 378:307" width="narrow">
        <Gifts />
      </PreviewFrame>

      <PreviewFrame title="Referral · Wide" figmaNode="379:18035 · 402:22731" width={1032}>
        <div className={classes.stack}>
          <Referrals />
        </div>
      </PreviewFrame>

      <PreviewFrame title="Referral · Narrow" figmaNode="379:18035 · 402:22731" width="narrow">
        <div className={classes.stack}>
          <Referrals />
        </div>
      </PreviewFrame>
    </>
  );
}
