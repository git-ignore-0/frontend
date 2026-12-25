// Figma CategoryTree 8:430. Controlled: the parent owns the selection and the open branches.
import { UnstyledButton, VisuallyHidden } from "@mantine/core";
import { useId, type CSSProperties } from "react";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import { ChevronIcon } from "../../shared/icons";
import selection from "../../shared/SelectedRow.module.css";
import stretched from "../../shared/StretchedTarget.module.css";
import classes from "./CategoryTree.module.css";

export type CategoryItem = { id: string; label: string; children?: CategoryItem[] };

export type CategoryTreeProps = {
  title: string;
  items: CategoryItem[];
  selectedId: string;
  expandedIds: string[];
  /** Accessible name of a branch's chevron; the open state is in `aria-expanded`. */
  toggleLabel: (label: string) => string;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  /** `false` drops the card and only speaks the title, for the category sheet. */
  framed?: boolean;
};

export function CategoryTree({ title, items, framed = true, ...tree }: CategoryTreeProps) {
  const titleId = useId();
  const heading = { id: titleId, children: title };
  return (
    <nav
      className={framed ? `${card.card} ${classes.root}` : undefined}
      data-state="default"
      aria-labelledby={titleId}
    >
      {framed ? (
        <span className={text.label} {...heading} />
      ) : (
        <VisuallyHidden component="span" {...heading} />
      )}
      <Branch items={items} level={1} {...tree} />
    </nav>
  );
}

type BranchProps = Omit<CategoryTreeProps, "title" | "framed"> & { level: number };

function Branch({ items, level, ...tree }: BranchProps) {
  const { selectedId, expandedIds, toggleLabel, onSelect, onToggle } = tree;
  return (
    <ul className={classes.list}>
      {items.map(({ id, label, children }) => {
        const branch = Boolean(children?.length);
        const expanded = branch && expandedIds.includes(id);
        const selected = id === selectedId;
        return (
          <li key={id} className={classes.item}>
            <div
              className={`${classes.row} ${selection.selectable}`}
              data-level={level}
              data-selected={selected || undefined}
              style={{ "--nfv-tree-depth": level - 1 } as CSSProperties}
            >
              <span className={`${classes.leading} ${selection.slot}`}>
                {branch && (
                  <UnstyledButton
                    className={classes.toggle}
                    aria-label={toggleLabel(label)}
                    aria-expanded={expanded}
                    onClick={() => onToggle(id)}
                  >
                    <ChevronIcon direction={expanded ? "down" : "right"} />
                  </UnstyledButton>
                )}
              </span>
              <UnstyledButton
                className={`${stretched.target} ${classes.select}`}
                aria-current={selected ? "true" : undefined}
                onClick={() => onSelect(id)}
              >
                {label}
              </UnstyledButton>
            </div>
            {expanded && <Branch items={children!} level={level + 1} {...tree} />}
          </li>
        );
      })}
    </ul>
  );
}
