// The loading shape of a ProductCard: its shell and slots, so nothing moves when products arrive.
// Hidden from screen readers; the list around it says that it is loading. The bars are as wide
// as Figma 101:3522 draws them; the card keeps the ProductCard height, so nothing moves.
import { Skeleton } from "@mantine/core";
import { nfvTokens } from "../../theme/tokens";
import card from "./ProductCard.module.css";
import classes from "./ProductCardSkeleton.module.css";

export function ProductCardSkeleton() {
  return (
    <div className={`${card.root} ${classes.root}`} aria-hidden="true">
      <div className={card.image}>
        <Skeleton height="100%" />
      </div>
      <div className={card.heading}>
        <Skeleton height={nfvTokens.type.label.size} width="90%" />
        <Skeleton height={nfvTokens.type.micro.size} width="76%" />
      </div>
      <div className={card.price}>
        <Skeleton height="100%" width="70%" />
      </div>
      <Skeleton className={card.action} height="var(--nfv-control-default)" />
    </div>
  );
}
