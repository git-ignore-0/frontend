// Figma Store error / empty / noresult (101:3795, 101:3940, 101:4079): a page DataState in the
// middle of the place the grid would take. Needs an `nfv` query container above it.
import { DataState, type DataStateProps } from "../../shared/DataState";
import classes from "./CatalogMessage.module.css";

export type CatalogMessageProps = DataStateProps;

export function CatalogMessage(props: CatalogMessageProps) {
  return (
    <div className={classes.root}>
      <DataState {...props} />
    </div>
  );
}
