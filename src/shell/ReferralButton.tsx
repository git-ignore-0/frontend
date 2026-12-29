import { SHELL_COPY } from "@/data/shell-copy";
import type { Locale } from "@/types";
import { FloatingButton } from "@/ui/shared/FloatingButton";
import { AccountIcon } from "@/ui/shared/icons";
import { referralHref } from "./referral-button";

type ReferralButtonProps = {
  locale: Locale;
  /** The page has a floating button of its own below. */
  raised?: boolean;
};

/** The floating way to the customer's referral page. */
export function ReferralButton({ locale, raised }: ReferralButtonProps) {
  return (
    <FloatingButton
      side="right"
      variant="outline"
      icon={<AccountIcon icon="redeem" />}
      label={SHELL_COPY[locale].referFriends}
      href={referralHref(locale)}
      iconOnlyWhenNarrow
      raised={raised}
    />
  );
}
