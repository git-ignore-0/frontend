import classes from "./PageIntro.module.css";
import text from "./Text.module.css";

export type PageIntroProps = {
  title: string;
  description: string;
  /** An emoji before the title. */
  icon?: string;
  /** `h2` where the page already has its `h1`, as in the preview. */
  titleAs?: "h1" | "h2";
  /** `start`: at the left, above a list that begins there. Centred without it. */
  align?: "start";
};

/** The title of a page and what the page is about. */
export function PageIntro({
  title,
  description,
  icon,
  titleAs: Title = "h1",
  align,
}: PageIntroProps) {
  return (
    <div className={classes.root} data-align={align}>
      <Title className={`${text.title} ${classes.title}`}>
        {icon && <span aria-hidden="true">{icon} </span>}
        {title}
      </Title>
      <p className={`${text.body} ${text.muted} ${classes.description}`}>{description}</p>
    </div>
  );
}
