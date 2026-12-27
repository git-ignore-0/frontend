// Figma OrderCardSkeleton 185:253: the loading counterpart of OrderCard. Screens announce loading.
import { Skeleton } from "@mantine/core";
import card from "../../shared/Card.module.css";
import row from "./OrderCard.module.css";
import classes from "./OrderCardSkeleton.module.css";

const Block = ({ width, height = 12 }: { width: number; height?: number }) => (
  <Skeleton width={width} height={height} radius={4} />
);

export function OrderCardSkeleton() {
  return (
    <div className={`${card.card} ${classes.root}`} data-state="loading" aria-hidden="true">
      <div className={row.header}>
        <Block width={94} />
        <Block width={80} height={24} />
      </div>
      <div className={row.dates}>
        <Block width={116} />
        <Block width={158} />
      </div>
      <div className={row.items}>
        {[0, 1].map((item) => (
          <div key={item} className={row.item}>
            <Block width={44} height={44} />
            <div className={classes.lines}>
              <Block width={116} />
              <Block width={82} />
            </div>
          </div>
        ))}
      </div>
      <div className={card.divider} />
      <div className={row.total}>
        <Block width={96} />
        <Block width={72} />
      </div>
    </div>
  );
}
