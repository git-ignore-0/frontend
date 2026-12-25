"use client";

import { Button, Stack } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import {
  isReferralCode,
  normalizeReferralCode,
  referralErrorCopyKey,
} from "@/account/referral-presentation";
import { mergeReferralSummary } from "@/account/referral-state";
import { copyText } from "@/data/account-copy";
import { BENEFITS_COPY } from "@/data/benefits-copy";
import { useSubViewFocus } from "@/hooks/useSubViewFocus";
import { dateLabel, formatPoints } from "@/lib/format";
import { BenefitSection } from "@/screens/account/BenefitSection";
import { ReferralShare } from "@/screens/account/ReferralShare";
import { useListFooter } from "@/screens/account/useListFooter";
import { useNFV } from "@/state/NFVContext";
import type { Referrals } from "@/types";
import { BenefitInfoRow } from "@/ui/commerce/account/BenefitInfoRow";
import { BenefitList, BenefitRow } from "@/ui/commerce/account/BenefitList";
import {
  ReferralConditions,
  ReferralProgram,
  ReferralSteps,
} from "@/ui/commerce/account/ReferralProgram";
import { ReferrerForm, ReferrerSection } from "@/ui/commerce/account/ReferrerForm";
import { DataState } from "@/ui/shared/DataState";
import { StatusBadge } from "@/ui/shared/StatusBadge";
import text from "@/ui/shared/Text.module.css";

type ReferralsTabProps = {
  /** False behind another tab and behind the narrow hub. */
  active: boolean;
  /** The people invited in place of the program. */
  historyOpen: boolean;
  onOpenHistory: () => void;
};

/** The referral program with the customer's code and referrer, and below it the people invited. */
export function ReferralsTab({ active, historyOpen, onOpenHistory }: ReferralsTabProps) {
  const { data, ui, copyToClipboard } = useNFV();
  const { locale } = ui;
  const translate = (key: string) => copyText(locale, key);
  const invitees = data.referrals?.invitees ?? [];
  const footer = useListFooter("referrals", {
    count: invitees.length,
    visible: active && historyOpen,
  });
  const { titleRef, openerRef } = useSubViewFocus(historyOpen, active);
  const [sharing, setSharing] = useState(false);
  const shown = active && !historyOpen;
  // A dialog left open would come back with its tab, or with the data of a new session.
  if (sharing && !(shown && data.referrals)) setSharing(false);

  if (historyOpen)
    return (
      <BenefitSection resource="referrals" title={translate("ref.history")} titleRef={titleRef}>
        {({ invitedCount }) => (
          <Stack gap={footer ? "sm" : "md"}>
            <BenefitInfoRow
              label={translate("ref.invitedCount")}
              value={formatPoints(invitedCount ?? invitees.length, locale)}
            />
            <BenefitList
              empty={
                footer ? undefined : (
                  <DataState
                    state="empty"
                    title={translate("ref.noInvites")}
                    description={BENEFITS_COPY[locale].emptyBody}
                  />
                )
              }
              items={invitees.map((invitee) => (
                <BenefitRow
                  key={invitee.id}
                  title={invitee.name}
                  meta={dateLabel(invitee.date)}
                  badge={
                    <StatusBadge tone="success">{translate("ref.statusRecorded")}</StatusBadge>
                  }
                />
              ))}
              footer={footer}
            />
          </Stack>
        )}
      </BenefitSection>
    );

  return (
    <BenefitSection
      resource="referrals"
      title={translate("nav.referrals")}
      titleRef={titleRef}
      action={
        <Button ref={openerRef} variant="outline" miw={136} onClick={onOpenHistory}>
          {translate("ref.history")}
        </Button>
      }
    >
      {({ code = "" }) => (
        <Stack gap="lg">
          <ReferralProgram
            title={translate("ref.programTitle")}
            rewards={[
              {
                points: translate("ref.successfulPoints"),
                description: translate("ref.successfulLabel"),
              },
              {
                points: translate("ref.secondOrderBonus"),
                description: translate("ref.secondOrderLabel"),
              },
            ]}
            codeLabel={translate("ref.personalCode")}
            code={code}
            noCodeText={translate("ref.noCode")}
            copyLabel={translate("ref.copy")}
            shareLabel={translate("ref.share")}
            onCopy={() => void copyToClipboard(code)}
            onShare={() => setSharing(true)}
          />
          <Referrer active={shown} />
          <ReferralSteps
            title={translate("ref.howTitle")}
            description={translate("ref.howSubtitle")}
            steps={["One", "Two", "Three"].map((step) => ({
              title: translate(`ref.how${step}Title`),
              description: translate(`ref.how${step}Body`),
            }))}
          />
          <ReferralConditions
            title={translate("ref.terms")}
            conditions={["One", "Two", "Three", "Four", "Five"].map((condition) =>
              translate(`ref.condition${condition}`),
            )}
          />
          <ReferralShare opened={sharing} code={code} onClose={() => setSharing(false)} />
        </Stack>
      )}
    </BenefitSection>
  );
}

/** Who invited the customer, or the form that records it once. */
function Referrer({ active }: { active: boolean }) {
  const { data, ui, patch, setData, call, act, toast } = useNFV();
  const { locale, referrerDraft: draft } = ui;
  const translate = (key: string) => copyText(locale, key);
  const referrer = data.referrals?.referrer;
  const busy = ui.busyKeys.includes("referral:apply");

  // The button that sent the code is disabled while it is sent, and gone with the form afterwards.
  const titleRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wasBusy = useRef(busy);
  useEffect(() => {
    const answered = wasBusy.current && !busy;
    wasBusy.current = busy;
    if (answered && active && document.activeElement === document.body)
      (inputRef.current ?? titleRef.current)?.focus({ preventScroll: true });
  }, [busy, active]);

  function submit() {
    let code = "";
    void act(
      "referral:apply",
      () =>
        // `act` would put the failure in `ui.error`. `call` has already dealt with a lost session.
        call<Referrals>("applyReferralCode", { code: normalizeReferralCode(draft) }).catch(
          (error: unknown) => {
            code = error instanceof Error ? error.message : "";
            return undefined;
          },
        ),
      undefined,
      (result) => {
        if (!result?.referrer) {
          patch({ referrerError: translate(referralErrorCopyKey(code)) });
          return;
        }
        setData((current) => ({
          ...current,
          referrals: mergeReferralSummary(current.referrals, result),
        }));
        patch({ referrerDraft: "", referrerError: "" });
        toast(translate("ref.attachSuccess"));
      },
    );
  }

  if (!referrer && !data.referrals?.canEnterReferrer)
    return <span className={`${text.body} ${text.muted}`}>{translate("ref.notEligible")}</span>;

  return (
    <ReferrerSection
      title={translate(referrer ? "ref.attached" : "ref.enterTitle")}
      titleRef={titleRef}
    >
      {referrer ? (
        <BenefitInfoRow label={translate("ref.attached")} value={referrer.name || "—"} />
      ) : (
        <ReferrerForm
          value={draft}
          format={normalizeReferralCode}
          valid={isReferralCode(draft)}
          busy={busy}
          error={ui.referrerError}
          labels={{ code: translate("ref.enterPlaceholder"), submit: translate("ref.attach") }}
          inputRef={inputRef}
          onChange={(value) => patch({ referrerDraft: value, referrerError: "" })}
          onSubmit={submit}
        />
      )}
    </ReferrerSection>
  );
}
