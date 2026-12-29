import text from "../shared/Text.module.css";
import classes from "./TrackerIntro.module.css";

export type TrackerIntroProps = {
  title: string;
  description: string;
  /** `h2` where the page already has its `h1`, as in the preview. */
  titleAs?: "h1" | "h2";
};

export function TrackerIntro({ title, description, titleAs: Title = "h1" }: TrackerIntroProps) {
  return (
    <div className={classes.root}>
      <Title className={`${text.title} ${classes.title}`}>
        <span aria-hidden="true">🌱 </span>
        {title}
      </Title>
      <p className={`${text.body} ${text.muted} ${classes.description}`}>{description}</p>
    </div>
  );
}

/** Where the figures below it come from. */
export function TrackerNote({ title, description }: { title: string; description: string }) {
  return (
    <p className={`${text.body} ${classes.note}`}>
      <strong className={classes.noteTitle}>{title}</strong> {description}
    </p>
  );
}
