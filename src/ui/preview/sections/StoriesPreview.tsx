"use client";

import { Button } from "@mantine/core";
import { useState, type ReactNode } from "react";
import { AdaptiveDialog } from "../../shared/AdaptiveDialog";
import { DataState } from "../../shared/DataState";
import { FloatingButton } from "../../shared/FloatingButton";
import { AccountIcon, MessageIcon } from "../../shared/icons";
import { PageIntro } from "../../shared/PageIntro";
import { SidePanel, SidePanelIntro, SidePanelMessage } from "../../shared/SidePanel";
import { StoryCard, StoryGrid, StoryList, type StoryCardProps } from "../../stories/StoryCard";
import { StoryDetails, StoryText, type StoryDetailsProps } from "../../stories/StoryDetails";
import { StoryFilters } from "../../stories/StoryFilters";
import { noop } from "../fixtures";
import { PreviewFrame } from "../PreviewFrame";
import layout from "./AccountPreview.module.css";
import buttons from "./CartPreview.module.css";
import classes from "./StoriesPreview.module.css";

const NO_FIGMA = "không có — theo Cart 33:1939 và dialog nông trại";
const LONG_QUOTE =
  "Từ ngày trồng theo Natural Farming, đất tơi hơn, rau ngọt hơn và cả nhà yên tâm ăn. Mỗi sáng ra vườn tôi lại thấy giun, thấy ong, thấy những thứ mà mười năm trước đã biến mất khỏi mảnh đất này.";
const PARAGRAPH =
  "Năm đầu tiên sản lượng giảm gần một nửa. Chúng tôi ủ phân, phủ rơm và chờ đất hồi lại.\nĐến vụ thứ ba thì rau lên đều, khách quen quay lại nhiều hơn.";

const FARMER = { tone: "success", label: "Nông dân" } as const;
const CUSTOMER = { tone: "neutral", label: "Khách hàng" } as const;

function sample(name: string, props?: Partial<StoryCardProps>): StoryCardProps {
  return {
    name,
    byline: "Trồng rau · Ba Vì, Hà Nội",
    tag: FARMER,
    quote: "Đất khoẻ thì cây khoẻ.",
    picture: { src: "/ui-preview/gallery-1.jpg" },
    labels: { button: "Đọc câu chuyện", open: `Đọc câu chuyện của ${name}` },
    onOpen: noop,
    ...props,
  };
}

const STORIES = [
  sample("Nguyễn Thị Lan", { quote: LONG_QUOTE }),
  sample("Trần Văn Bình", { tag: CUSTOMER, picture: undefined }),
  sample("Gia đình bác Nguyễn Hoàng Minh Châu ở thôn Yên Bài", {
    byline: "Chủ nông trại rau hữu cơ và vườn ươm cây ăn quả · Xã Yên Bài, huyện Ba Vì, Hà Nội",
    picture: { src: "/ui-preview/gallery-2.jpg" },
  }),
];

function Filters() {
  const [value, setValue] = useState("all");
  return (
    <StoryFilters
      label="Lọc câu chuyện"
      value={value}
      options={[
        { value: "all", label: "Tất cả" },
        { value: "customer", label: "Khách hàng" },
        { value: "farmer", label: "Nông dân" },
      ]}
      countText="12 câu chuyện"
      onChange={setValue}
    />
  );
}

const page = (
  <div className={layout.stack}>
    <PageIntro
      titleAs="h2"
      align="start"
      title="Câu chuyện từ nông trại và bàn ăn"
      description="Những chia sẻ từ khách hàng và nông dân đồng hành cùng chúng tôi."
    />
    <Filters />
    <StoryGrid title="Câu chuyện cộng đồng">
      {STORIES.map((story, index) => (
        <StoryCard key={story.name} {...story} layout={index ? "card" : "feature"} />
      ))}
    </StoryGrid>
  </div>
);

const features = (
  <StoryList>
    <StoryCard {...sample("Lê Văn Tâm")} layout="feature" />
    <StoryCard {...STORIES[0]} layout="feature" picture={undefined} />
  </StoryList>
);

function Details({
  story,
  stacked,
  children,
}: Pick<StoryDetailsProps, "stacked" | "children"> & {
  story: StoryCardProps;
}) {
  const { picture, tag, quote, name, byline } = story;
  return (
    <StoryDetails
      {...{ tag, quote, name, byline, stacked }}
      picture={picture && { ...picture, alt: `Ảnh của ${name}` }}
    >
      {children}
    </StoryDetails>
  );
}

const STORY_BODIES: Record<string, ReactNode> = {
  "Câu chuyện dài": <StoryText>{Array(8).fill(PARAGRAPH).join("\n\n")}</StoryText>,
  "Đang tải": <DataState state="loadingInline" title="Đang tải câu chuyện đầy đủ…" />,
  Lỗi: (
    <DataState
      state="errorInline"
      title="Chưa tải được câu chuyện đầy đủ"
      description="Vui lòng thử lại."
      actionLabel="Thử lại"
      onAction={noop}
    />
  ),
};

const PANEL_BODIES: Record<string, ReactNode> = {
  "Có câu chuyện": (
    <StoryList>
      {STORIES.map((story, index) => (
        <StoryCard key={story.name} {...story} layout={index ? "row" : "card"} />
      ))}
    </StoryList>
  ),
  "Đang tải": <SidePanelMessage state="loading" title="Đang tải câu chuyện…" />,
  Lỗi: (
    <SidePanelMessage
      state="error"
      title="Chưa tải được câu chuyện"
      description="Vui lòng thử lại."
      actionLabel="Thử lại"
      onAction={noop}
    />
  ),
  Trống: (
    <SidePanelMessage
      state="empty"
      title="Không tìm thấy câu chuyện"
      description="Chúng tôi đang cập nhật thêm nội dung cho mục này."
    />
  ),
};

/** One button per state; `children` draws the overlay of the state last opened. */
function Samples({
  bodies,
  children,
}: {
  bodies: Record<string, ReactNode>;
  children: (overlay: { opened: boolean; onClose: () => void; body: ReactNode }) => ReactNode;
}) {
  const [name, setName] = useState(Object.keys(bodies)[0]);
  const [opened, setOpened] = useState(false);
  return (
    <div className={buttons.buttons}>
      {Object.keys(bodies).map((item) => (
        <Button
          key={item}
          variant="default"
          onClick={() => {
            setName(item);
            setOpened(true);
          }}
        >
          {item}
        </Button>
      ))}
      {children({ opened, onClose: () => setOpened(false), body: bodies[name] })}
    </div>
  );
}

export function StoriesPreview() {
  return (
    <>
      <PreviewFrame title="Trang · Wide" figmaNode={NO_FIGMA} width="wide">
        {page}
      </PreviewFrame>
      <PreviewFrame title="Trang · Medium" figmaNode={NO_FIGMA} width={768}>
        {page}
      </PreviewFrame>
      <PreviewFrame title="Trang · Narrow" figmaNode={NO_FIGMA} width="narrow">
        {page}
      </PreviewFrame>
      <PreviewFrame
        title="Thẻ lớn · câu ngắn, không có ảnh · Wide"
        figmaNode={NO_FIGMA}
        width="wide"
      >
        {features}
      </PreviewFrame>
      <PreviewFrame
        title="Thẻ lớn · câu ngắn, không có ảnh · Narrow"
        figmaNode={NO_FIGMA}
        width="narrow"
      >
        {features}
      </PreviewFrame>
      <PreviewFrame title="Nút nổi · theo cỡ cửa sổ" figmaNode={NO_FIGMA} width={768}>
        <div className={classes.window}>
          <FloatingButton
            side="left"
            variant="filled"
            icon={<MessageIcon />}
            label="Lời chứng"
            expanded={false}
            onOpen={noop}
          />
          <FloatingButton
            side="right"
            variant="outline"
            icon={<AccountIcon icon="redeem" />}
            label="Giới thiệu bạn bè"
            href="#5c"
            iconOnlyWhenNarrow
          />
          <FloatingButton
            side="right"
            variant="outline"
            icon={<AccountIcon icon="redeem" />}
            label="Giới thiệu bạn bè (trang CSA)"
            href="#5c"
            iconOnlyWhenNarrow
            raised
          />
        </div>
      </PreviewFrame>
      <PreviewFrame title="Chi tiết · Wide" figmaNode={NO_FIGMA} width={948}>
        <Details story={STORIES[0]} stacked={false}>
          <StoryText>{PARAGRAPH}</StoryText>
        </Details>
      </PreviewFrame>
      <PreviewFrame title="Chi tiết · không có ảnh, xếp dọc" figmaNode={NO_FIGMA} width="narrow">
        <Details story={STORIES[1]} stacked>
          <StoryText>{PARAGRAPH}</StoryText>
        </Details>
      </PreviewFrame>
      <PreviewFrame title="Hộp thoại · 3 trạng thái" figmaNode={NO_FIGMA} width="narrow">
        <Samples bodies={STORY_BODIES}>
          {({ body, ...overlay }) => (
            <AdaptiveDialog
              {...overlay}
              title="Câu chuyện cộng đồng"
              closeLabel="Đóng chi tiết câu chuyện"
              size="wide"
            >
              {(sheet) => (
                <Details story={STORIES[0]} stacked={sheet}>
                  {body}
                </Details>
              )}
            </AdaptiveDialog>
          )}
        </Samples>
      </PreviewFrame>
      <PreviewFrame title="Ngăn kéo · 4 trạng thái" figmaNode={NO_FIGMA} width="narrow">
        <Samples bodies={PANEL_BODIES}>
          {({ body, ...overlay }) => (
            <SidePanel
              {...overlay}
              title="Những câu chuyện"
              closeLabel="Đóng danh sách câu chuyện cộng đồng"
              footer={<Button fullWidth>Xem tất cả câu chuyện</Button>}
            >
              <SidePanelIntro>
                Các câu chuyện nổi bật từ khách hàng và nông dân trong cộng đồng.
              </SidePanelIntro>
              {body}
            </SidePanel>
          )}
        </Samples>
      </PreviewFrame>
    </>
  );
}
