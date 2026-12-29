"use client";

import { Stack } from "@mantine/core";
import type { ReactNode } from "react";
import { DataState } from "../../shared/DataState";
import { PageContainer } from "../../shared/PageContainer";
import { PageIntro } from "../../shared/PageIntro";
import { RichText, type RichNode } from "../../shared/RichText";
import { WorkshopCard, type WorkshopCardProps } from "../../workshops/WorkshopCard";
import {
  WorkshopDetailLayout,
  type WorkshopDetailLayoutProps,
} from "../../workshops/WorkshopDetailLayout";
import { WorkshopFacts } from "../../workshops/WorkshopFacts";
import { WorkshopSection } from "../../workshops/WorkshopSection";
import { noop } from "../fixtures";
import { PreviewFrame } from "../PreviewFrame";

const NO_FIGMA = "không có — tự cân đối từ token";
const HREF = "#5b";
const UPCOMING = { tone: "success", label: "Sắp diễn ra" } as const;
const SUMMARY = "Quan sát đất, hệ rễ và cách ủ phân tại một vườn rau ở ngoại thành Hà Nội.";

function sample(title: string, props?: Partial<WorkshopCardProps>): WorkshopCardProps {
  return {
    href: HREF,
    title,
    summary: SUMMARY,
    date: {
      dateTime: "2026-11-12T10:00:00+07:00",
      day: "12",
      month: "Th 11",
      label: "12/11/2026 · 10:00–11:00",
    },
    status: UPCOMING,
    openLabel: "Xem chi tiết",
    openAriaLabel: `Xem chi tiết: ${title}`,
    ...props,
  };
}

const CARDS = [
  sample("Đất sống", {
    status: { tone: "warning", label: "Đang diễn ra" },
    date: {
      dateTime: "2026-11-12T10:00:00+07:00",
      day: "12",
      month: "Th 11",
      label: "12/11/2026 · 10:00 – 14/11/2026 · 16:00",
    },
  }),
  sample(
    "Từ quan sát đến thực hành: một ngày làm đất, gieo hạt và ủ phân cùng các gia đình trồng rau theo mùa ở Ba Vì",
  ),
  sample("Living soil", {
    summary: "Observe soil and roots on a farm near Hanoi.",
    lang: "en",
    note: "Nội dung này hiện chỉ có bằng tiếng Anh.",
  }),
];
const PAST = sample("Ủ phân tại nhà", { status: { tone: "neutral", label: "Đã diễn ra" } });

const paragraph = (text: string): RichNode => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});
const DOCUMENT: RichNode = {
  type: "doc",
  content: [
    paragraph(SUMMARY),
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Nội dung" }] },
    {
      type: "bulletList",
      content: ["Đất và vi sinh vật", "Hệ rễ"].map((text) => ({
        type: "listItem",
        content: [paragraph(text)],
      })),
    },
    { type: "blockquote", content: [paragraph("Đất khoẻ thì cây khoẻ.")] },
    { type: "image", attrs: { src: "/ui-preview/gallery-1.jpg", alt: "Vườn rau" } },
    paragraph("Mang theo mũ và nước uống."),
  ],
};

function ListPage({ children }: { children: ReactNode }) {
  return (
    <PageContainer spacing="page">
      <Stack gap="xl" maw="50rem" mx="auto">
        <PageIntro
          titleAs="h2"
          title="Workshop"
          description="Gặp gỡ, quan sát và thực hành Natural Farming trong bối cảnh địa phương."
        />
        {children}
      </Stack>
    </PageContainer>
  );
}

const list = (
  <ListPage>
    <WorkshopSection title="Lịch workshop" count="3 buổi">
      {CARDS.map((card) => (
        <WorkshopCard key={card.title} {...card} />
      ))}
    </WorkshopSection>
    <WorkshopSection title="Đã tổ chức" count="1 buổi">
      <WorkshopCard {...PAST} />
    </WorkshopSection>
  </ListPage>
);

const error = (title: string) => (
  <DataState
    state="error"
    title={title}
    description="Vui lòng thử lại."
    actionLabel="Thử lại"
    onAction={noop}
  />
);

function Detail({
  open,
  ...props
}: { open?: boolean } & Partial<Pick<WorkshopDetailLayoutProps, "lang" | "notice" | "title">>) {
  return (
    <WorkshopDetailLayout
      back={{ label: "Quay lại", href: HREF }}
      status={UPCOMING}
      title="Đất sống"
      summary={SUMMARY}
      facts={
        <WorkshopFacts
          label="Thông tin workshop"
          items={[
            { id: "status", label: "Trạng thái", value: UPCOMING.label },
            { id: "date", label: "Thời gian", value: "12/11/2026 · 10:00–11:00" },
          ]}
          register={
            open
              ? {
                  href: "https://example.com/",
                  label: "Đăng ký workshop",
                  ariaLabel: "Đăng ký workshop (mở trong tab mới)",
                }
              : undefined
          }
        />
      }
      {...props}
    >
      <RichText document={DOCUMENT} media />
    </WorkshopDetailLayout>
  );
}

const NOTICE = {
  text: "Nội dung này hiện chỉ có bằng tiếng Anh.",
  link: { label: "Đọc bản gốc", href: HREF },
};

export function WorkshopPreview() {
  return (
    <>
      <PreviewFrame title="Danh sách · Wide" figmaNode={NO_FIGMA} width="wide">
        {list}
      </PreviewFrame>
      <PreviewFrame title="Danh sách · Narrow" figmaNode={NO_FIGMA} width="narrow">
        {list}
      </PreviewFrame>
      <PreviewFrame title="Danh sách · trống" figmaNode={NO_FIGMA} width="narrow">
        <ListPage>
          <WorkshopSection title="Lịch workshop" count="0 buổi">
            <DataState
              state="emptyInline"
              title="Chưa có workshop mới được công bố."
              description="Lịch mới sẽ được đăng ở đây."
            />
          </WorkshopSection>
          <WorkshopSection title="Đã tổ chức" count="0 buổi">
            <DataState
              state="emptyInline"
              title="Chưa có workshop đã tổ chức."
              description="Workshop sẽ hiện ở đây sau khi kết thúc."
            />
          </WorkshopSection>
        </ListPage>
      </PreviewFrame>
      <PreviewFrame title="Danh sách · đang tải" figmaNode={NO_FIGMA} width={768}>
        <ListPage>
          <DataState state="loading" title="Đang tải workshop…" />
        </ListPage>
      </PreviewFrame>
      <PreviewFrame title="Danh sách · lỗi" figmaNode={NO_FIGMA} width={768}>
        <ListPage>{error("Chưa tải được danh sách workshop")}</ListPage>
      </PreviewFrame>
      <PreviewFrame title="Chi tiết · mở đăng ký · Wide" figmaNode={NO_FIGMA} width="wide">
        <Detail open />
      </PreviewFrame>
      <PreviewFrame title="Chi tiết · ngôn ngữ khác · Medium" figmaNode={NO_FIGMA} width={768}>
        <Detail lang="en" notice={NOTICE} title="Living soil" />
      </PreviewFrame>
      <PreviewFrame title="Chi tiết · Narrow" figmaNode={NO_FIGMA} width="narrow">
        <Detail open notice={NOTICE} />
      </PreviewFrame>
    </>
  );
}
