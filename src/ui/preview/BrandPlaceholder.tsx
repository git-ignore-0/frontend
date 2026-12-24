import classes from "./BrandPlaceholder.module.css";

/** The Figma header's brand text; the app passes its logo instead. */
export function BrandPlaceholder() {
  return (
    <>
      <span className={classes.name}>Natural Farming</span>
      <span className={classes.country}>VIETNAM</span>
    </>
  );
}
