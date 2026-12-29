"use client";

import { Button } from "@mantine/core";
import { useState } from "react";
import { AdaptiveDialog } from "../../shared/AdaptiveDialog";
import { DataState } from "../../shared/DataState";
import { PageIntro } from "../../shared/PageIntro";
import { FarmCard, FarmGrid, type FarmCardProps } from "../../tracker/FarmCard";
import { FarmDetails } from "../../tracker/FarmDetails";
import { FarmField } from "../../tracker/FarmField";
import type { MilestoneIconName } from "../../tracker/MilestoneIcon";
import { MilestoneLegend } from "../../tracker/MilestoneLegend";
import { PhotoViewer } from "../../tracker/PhotoViewer";
import { TrackerNote } from "../../tracker/TrackerNote";
import { TrackerStats } from "../../tracker/TrackerStats";
import { noop } from "../fixtures";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./AccountPreview.module.css";

const NO_FIGMA = "không có — tự cân đối từ token";
const photo = (position: number) => `/ui-preview/gallery-${position}.jpg`;
const PHOTOS = [1, 2, 3, 4, 5].map(photo);

const MILESTONES: { icon: MilestoneIconName; minimum: number; name: string }[] = [
  { icon: "sprout", minimum: 10, name: "Bắt đầu phát triển" },
  { icon: "harvest", minimum: 20, name: "Chăm lo cho gia đình" },
  { icon: "people", minimum: 30, name: "Dẫn dắt cộng đồng" },
];

const STATS = [
  { id: "farms", label: "NÔNG TRẠI TRONG NHÓM", value: 4 },
  { id: "oneMonth", label: "TỔNG LƯỢT ĐĂNG KÝ GÓI 1 THÁNG", value: 0 },
  { id: "sixMonth", label: "TỔNG LƯỢT ĐĂNG KÝ GÓI 6 THÁNG", value: 101 },
  { id: "leaders", label: "ĐÃ ĐẠT MỐC DẪN DẮT CỘNG ĐỒNG", value: 1 },
];

function sample(
  name: string,
  count: number,
  icon: MilestoneIconName,
  label: string,
  photo?: string,
): FarmCardProps {
  return {
    name,
    location: "Ba Vì, Hà Nội",
    photo: photo ? { src: photo, alt: name } : undefined,
    milestone: { icon, label },
    leaderLabel: icon === "people" ? "Đã đạt mốc Dẫn dắt cộng đồng" : undefined,
    sixMonths: { value: count, goal: "/ 30", label: "lượt đăng ký gói 6 tháng" },
    oneMonth: { value: 3, label: "lượt đăng ký gói 1 tháng" },
    progress: {
      percent: Math.min(100, Math.round((count / 30) * 100)),
      label: `${name}: ${count} lượt đăng ký gói 6 tháng`,
      marks: [0, 10, 20, 30].map((value) => ({
        value,
        at: (value / 30) * 100,
        reached: count >= value,
      })),
    },
    note: `Mỗi lượt đăng ký gói 6 tháng đưa ${name} đến gần cột mốc tiếp theo.`,
    openLabel: "Xem chi tiết nông trại",
    openAriaLabel: `Thông tin phát triển của ${name}`,
    onOpen: noop,
  };
}

const FARMS = [
  sample("Vườn Mầm", 4, "seed", "Hạt giống đã gieo"),
  sample("Nông trại An Hòa", 12, "sprout", "Bắt đầu phát triển", photo(1)),
  sample("Nông trại rau hữu cơ của gia đình bác Nguyễn", 25, "harvest", "Chăm lo cho gia đình"),
  sample("Đồi Xanh", 60, "people", "Dẫn dắt cộng đồng", photo(2)),
];

function Page({ loading }: { loading?: boolean }) {
  return (
    <div className={classes.stack}>
      <PageIntro
        icon="🌱"
        titleAs="h2"
        title="Từ hạt giống đến mùa thu hoạch — Hành trình phát triển CSA"
        description="Mỗi lượt đăng ký CSA 6 tháng giúp câu chuyện của người nông dân tiến về phía trước."
      />
      <MilestoneLegend
        label="Các cột mốc phát triển CSA"
        items={MILESTONES.map((item) => ({ ...item, description: "", thresholdLabel: "" }))}
      />
      <TrackerNote
        title="Dữ liệu đăng ký CSA đang được cập nhật."
        description="Bảng theo dõi cập nhật khi có số liệu mới."
      />
      <TrackerStats
        items={loading ? STATS.map((item) => ({ ...item, value: undefined })) : STATS}
        loadingLabel="Đang tải"
      />
      {loading ? (
        <DataState state="loadingGrid" title="Đang tải hành trình của các nông trại…" />
      ) : (
        <>
          <FarmField
            title="Những nông trại lớn lên cùng cộng đồng"
            description="Mỗi lượt đăng ký giúp nông trại xây dựng một tương lai ổn định hơn."
            label="Khu vực theo dõi sự phát triển của các nông trại CSA"
            farms={FARMS.map(({ name, milestone, sixMonths, progress }) => ({
              id: name,
              name,
              icon: milestone.icon,
              iconSize: 20 + Math.min(sixMonths.value, 40),
              progressLabel: progress.label,
            }))}
          />
          <FarmGrid title="Chi tiết phát triển của các nông trại">
            {FARMS.map((farm) => (
              <FarmCard key={farm.name} {...farm} />
            ))}
          </FarmGrid>
        </>
      )}
    </div>
  );
}

type DetailsProps = { count: number; stacked: boolean; onPhoto: (id: string) => void };

function Details({ count, stacked, onPhoto }: DetailsProps) {
  return (
    <FarmDetails
      name="Nông trại An Hòa"
      location="Ba Vì, Hà Nội"
      description={"Gia đình trồng rau theo mùa.\nMỗi tuần có một đợt thu hoạch."}
      icon="sprout"
      photos={PHOTOS.slice(0, count).map((src, index) => ({
        id: `${index}`,
        thumbnailSrc: src,
        mainSrc: src,
        alt: "Ảnh nông trại",
      }))}
      stacked={stacked}
      labels={{
        about: "Giới thiệu nông trại",
        photos: "Ảnh nông trại",
        count: `${count} ảnh`,
        viewPhoto: "Xem ảnh",
        photo: (position) => `Mở ảnh nông trại ${position} trên ${count}`,
      }}
      onPhoto={onPhoto}
      onPhotoFail={noop}
    />
  );
}

function Dialogs() {
  const [opened, setOpened] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [index, setIndex] = useState(0);
  const count = PHOTOS.length;
  return (
    <div className={classes.stack}>
      <Button onClick={() => setOpened(true)}>Mở chi tiết nông trại</Button>
      <AdaptiveDialog
        opened={opened}
        title="Thông tin nông trại"
        closeLabel="Đóng thông tin nông trại"
        size="wide"
        closeOnEscape={!viewing}
        onClose={() => setOpened(false)}
      >
        {(sheet) => (
          <Details
            count={count}
            stacked={sheet}
            onPhoto={(id) => {
              setIndex(Number(id));
              setViewing(true);
            }}
          />
        )}
      </AdaptiveDialog>
      <PhotoViewer
        opened={viewing}
        title={`Nông trại An Hòa · ${index + 1} / ${count}`}
        photo={{ src: PHOTOS[index], alt: "Ảnh nông trại" }}
        single={false}
        labels={{ close: "Đóng trình xem ảnh", previous: "Ảnh trước", next: "Ảnh tiếp theo" }}
        onMove={(step) => setIndex((index + step + count) % count)}
        onFail={noop}
        onClose={() => setViewing(false)}
      />
    </div>
  );
}

export function TrackerPreview() {
  return (
    <>
      <PreviewFrame title="Trang · Wide" figmaNode={NO_FIGMA} width="wide">
        <Page />
      </PreviewFrame>
      <PreviewFrame title="Trang · Medium" figmaNode={NO_FIGMA} width={768}>
        <Page />
      </PreviewFrame>
      <PreviewFrame title="Trang · Narrow" figmaNode={NO_FIGMA} width="narrow">
        <Page />
      </PreviewFrame>
      <PreviewFrame title="Đang tải · Narrow" figmaNode={NO_FIGMA} width="narrow">
        <Page loading />
      </PreviewFrame>
      <PreviewFrame title="Trống và lỗi" figmaNode={NO_FIGMA} width={768}>
        <div className={classes.stack}>
          <DataState
            state="empty"
            title="Chưa có nông trại để hiển thị"
            description="Các nông trại sẽ xuất hiện tại đây khi có dữ liệu."
          />
          <DataState
            state="error"
            title="Không thể tải hành trình nông trại"
            description="Vui lòng thử lại."
            actionLabel="Thử lại"
            onAction={noop}
          />
        </div>
      </PreviewFrame>
      <PreviewFrame title="FarmDetails · không có ảnh" figmaNode={NO_FIGMA} width={948}>
        <Details count={0} stacked={false} onPhoto={noop} />
      </PreviewFrame>
      <PreviewFrame title="FarmDetails · một ảnh, xếp dọc" figmaNode={NO_FIGMA} width="narrow">
        <Details count={1} stacked onPhoto={noop} />
      </PreviewFrame>
      <PreviewFrame title="Hộp thoại và trình xem ảnh" figmaNode={NO_FIGMA} width="narrow">
        <Dialogs />
      </PreviewFrame>
    </>
  );
}
