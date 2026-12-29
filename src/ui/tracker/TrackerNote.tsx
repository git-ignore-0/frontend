import text from "../shared/Text.module.css";
import classes from "./TrackerNote.module.css";

/** Where the figures below it come from. */
export function TrackerNote({ title, description }: { title: string; description: string }) {
  return (
    <p className={`${text.body} ${classes.note}`}>
      <strong className={classes.noteTitle}>{title}</strong> {description}
    </p>
  );
}
