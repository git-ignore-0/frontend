// Figma DataState 8:903.
import { Button, Skeleton, ThemeIcon, VisuallyHidden } from "@mantine/core";
import classes from "./DataState.module.css";
import { StatusIcon, type StatusIconName } from "./icons";
import { RetryActionIcon } from "./RetryActionIcon";

type LoadingKind = "loading" | "loadingGrid" | "loadingInline";
/** States that can carry an action. */
type ActionKind = "error" | "errorInline" | "offline" | "emptySearch" | "auth";
type MessageKind = "empty" | "emptyInline" | ActionKind;

type Copy = { title: string; description: string };
// The text and its callback come together; without them no action is drawn.
type Action =
  { actionLabel: string; onAction: () => void } | { actionLabel?: never; onAction?: never };

export type DataStateProps =
  /** `title` is read by screen readers. */
  | { state: LoadingKind; title: string }
  | ({ state: "empty" | "emptyInline" } & Copy)
  /** In `error`, `errorInline` and `offline`, `actionLabel` names the retry icon. */
  | ({ state: ActionKind } & Copy & Action);

export type DataStateKind = DataStateProps["state"];

type Look = {
  icon: StatusIconName;
  /** What Figma draws as the action, and the button width it gives. */
  action?: { kind: "retry" | "outline" | "filled"; minWidth?: number };
};

const RETRY = { kind: "retry" } as const;

const LOOKS: Record<MessageKind, Look> = {
  empty: { icon: "inbox" },
  error: { icon: "alert-circle", action: RETRY },
  emptySearch: { icon: "search-off", action: { kind: "outline", minWidth: 128 } },
  auth: { icon: "lock", action: { kind: "filled", minWidth: 118 } },
  offline: { icon: "wifi-off", action: RETRY },
  emptyInline: { icon: "inbox" },
  errorInline: { icon: "alert-circle", action: RETRY },
};

const bar = (width: number | string, height: number) => <Skeleton width={width} height={height} />;

// Each skeleton follows the shape of what is loading.
function Skeletons({ state }: { state: LoadingKind }) {
  if (state === "loadingInline") {
    return [320, 230, 280].map((width) => <Skeleton key={width} maw={width} height={12} />);
  }
  if (state === "loadingGrid") {
    return (
      <div className={classes.grid}>
        {[0, 1].map((card) => (
          <div key={card} className={classes.card}>
            {bar("100%", 96)}
            {bar(114, 12)}
            {bar(78, 12)}
            {bar("100%", 30)}
          </div>
        ))}
      </div>
    );
  }
  return [0, 1, 2].map((row) => (
    <div key={row} className={classes.listRow}>
      {bar(44, 44)}
      <div className={classes.lines}>
        <Skeleton maw={160} height={12} />
        <Skeleton maw={108} height={10} />
      </div>
      {bar(80, 12)}
    </div>
  ));
}

export function DataState(props: DataStateProps) {
  // Only the loading states have no description.
  if (!("description" in props)) {
    return (
      <div className={classes.root} data-state={props.state}>
        <VisuallyHidden component="span" role="status">
          {props.title}
        </VisuallyHidden>
        <div className={classes.placeholder} aria-hidden="true">
          <Skeletons state={props.state} />
        </div>
      </div>
    );
  }

  const { state, title, description } = props;
  const look = LOOKS[state];
  const inline = state === "emptyInline" || state === "errorInline";
  const error = state === "error" || state === "errorInline";
  const action =
    look.action && "onAction" in props && props.onAction ? (
      look.action.kind === "retry" ? (
        <RetryActionIcon label={props.actionLabel} onClick={props.onAction} />
      ) : (
        <Button
          variant={look.action.kind}
          size="compact"
          miw={look.action.minWidth}
          onClick={props.onAction}
        >
          {props.actionLabel}
        </Button>
      )
    ) : null;
  const icon = (
    <ThemeIcon
      className={classes.icon}
      data-tone={error ? "error" : undefined}
      size={inline ? 36 : 48}
      radius="50%"
    >
      <StatusIcon name={look.icon} size={inline ? 20 : 26} />
    </ThemeIcon>
  );
  const text = (
    // An error is announced once, as one block.
    <div className={classes.text} role={error ? "alert" : undefined}>
      <p className={classes.title}>{title}</p>
      <p className={classes.description}>{description}</p>
    </div>
  );

  return (
    <div className={classes.root} data-state={state}>
      {inline ? (
        <>
          <div className={classes.row}>
            {icon}
            {text}
          </div>
          {action ? <div className={classes.rowAction}>{action}</div> : null}
        </>
      ) : (
        <>
          {icon}
          {text}
          {action}
        </>
      )}
    </div>
  );
}
