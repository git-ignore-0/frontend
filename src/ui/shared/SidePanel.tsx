// The frame of Figma Cart / Overlay 33:1939 (Wide) and 33:2034 (Narrow): what it holds scrolls between
// the header and a footer that always stays.
import { Drawer } from "@mantine/core";
import type { ReactNode } from "react";
import { DataState, type DataStateProps } from "./DataState";
import { drawerCloseButton } from "./drawer-close";
import drawer from "./Drawer.module.css";
import classes from "./SidePanel.module.css";
import text from "./Text.module.css";

export type SidePanelProps = {
  opened: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  /** Called once the closed panel is gone. */
  onClosed?: () => void;
  /** `false` while another dialog lies on top: Escape reaches every open one. */
  closeOnEscape?: boolean;
  footer: ReactNode;
  children: ReactNode;
};

/** A drawer at the right; the whole screen below 768 px. */
export function SidePanel({
  opened,
  title,
  closeLabel,
  onClose,
  onClosed,
  closeOnEscape,
  footer,
  children,
}: SidePanelProps) {
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      onExitTransitionEnd={onClosed}
      closeOnEscape={closeOnEscape}
      position="right"
      title={title}
      closeButtonProps={drawerCloseButton(closeLabel)}
      classNames={{
        root: classes.root,
        header: `${drawer.header} ${classes.header}`,
        title: drawer.title,
        body: classes.body,
      }}
    >
      <div className={classes.scroll}>{children}</div>
      <div className={classes.footer}>{footer}</div>
    </Drawer>
  );
}

/** What the panel is about, above its content. */
export function SidePanelIntro({ children }: { children: ReactNode }) {
  return <p className={`${text.body} ${text.muted} ${classes.intro}`}>{children}</p>;
}

/** A DataState in place of the content: loading at the top, the others in the middle. */
export function SidePanelMessage(props: DataStateProps) {
  const loading = props.state.startsWith("loading");
  return (
    <div className={classes.message} data-placement={loading ? "top" : "middle"}>
      <DataState {...props} />
    </div>
  );
}
