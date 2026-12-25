"use client";

import { Button, Group, Modal, Stack, Textarea, TextInput } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { useRef, useState } from "react";
import {
  buildReferralShareTargets,
  buildReferralUrl,
  messageWithReferralUrl,
} from "@/account/referral-share";
import { copyText } from "@/data/account-copy";
import { useNFV } from "@/state/NFVContext";
import { BottomSheet } from "@/ui/shared/BottomSheet";
import { CopyActionIcon } from "@/ui/shared/CopyActionIcon";
import dialog from "@/ui/shared/Dialog.module.css";
import { drawerCloseButton } from "@/ui/shared/drawer-close";
import { newTabProps } from "@/ui/shared/links";
import text from "@/ui/shared/Text.module.css";

type ReferralShareProps = { opened: boolean; code: string; onClose: () => void };

/** Shares the invitation link: a dialog, and a bottom sheet below 768 px. */
export function ReferralShare({ opened, code, onClose }: ReferralShareProps) {
  const { locale } = useNFV().ui;
  const narrow = Boolean(useMediaQuery("(max-width: 767px)"));
  const [message, setMessage] = useState<string | null>(null);
  // Turning the phone changes one into the other only while neither is on screen: a dialog put in
  // place of an open sheet would lose the focus and the button to give it back to.
  const [sheet, setSheet] = useState(narrow);
  const [gone, setGone] = useState(true);
  if (opened && gone) setGone(false);
  if (!opened && gone && sheet !== narrow) setSheet(narrow);
  const closed = () => {
    setGone(true);
    setMessage(null);
  };

  const title = copyText(locale, "ref.shareDialogTitle");
  const closeLabel = copyText(locale, "ref.closeShareDialog");
  const body = <ShareBody code={code} narrow={sheet} message={message} onMessage={setMessage} />;
  return sheet ? (
    <BottomSheet
      opened={opened}
      title={title}
      closeLabel={closeLabel}
      onClose={onClose}
      onClosed={closed}
    >
      {body}
    </BottomSheet>
  ) : (
    <Modal
      opened={opened}
      onClose={onClose}
      onExitTransitionEnd={closed}
      title={title}
      size={520}
      closeButtonProps={drawerCloseButton(closeLabel)}
    >
      {body}
    </Modal>
  );
}

type ShareBodyProps = {
  code: string;
  narrow: boolean;
  /** `null` until the customer edits the default one. */
  message: string | null;
  onMessage: (message: string) => void;
};

/** Rendered in the browser only, once the dialog opens. */
function ShareBody({ code, narrow, message, onMessage }: ShareBodyProps) {
  const { ui, toast, copyToClipboard } = useNFV();
  const { locale } = ui;
  const translate = (key: string, vars?: Record<string, string>) => copyText(locale, key, vars);
  const touch = useMediaQuery("(pointer: coarse)", false, { getInitialValueInEffect: false });
  const native = (narrow || touch) && typeof navigator.share === "function";
  const sharing = useRef(false);

  const { origin } = window.location;
  const link = buildReferralUrl(origin, code, locale);
  const written = message ?? translate("ref.defaultShareMessage", { link });
  const shared = messageWithReferralUrl(written, link);

  async function shareNatively() {
    // A second request while the device's own sheet is open would fail.
    if (sharing.current) return;
    sharing.current = true;
    try {
      await navigator.share({ title: translate("ref.shareDialogTitle"), text: shared });
    } catch (error) {
      if ((error as Partial<Error> | null)?.name !== "AbortError")
        toast(translate("ref.nativeShareFailed"), "error");
    } finally {
      sharing.current = false;
    }
  }

  function platforms() {
    const targets = buildReferralShareTargets({
      origin,
      code,
      locale,
      message: written,
      emailSubject: translate("ref.emailShareSubject"),
    });
    return (
      <div>
        <p className={`${dialog.label} ${text.label}`}>{translate("ref.shareOn")}</p>
        <Group grow gap="sm">
          {(
            [
              { name: "facebook", label: "ref.shareOnFacebook", newTab: true },
              { name: "whatsapp", label: "ref.shareViaWhatsApp", newTab: true },
              { name: "email", label: "ref.shareByEmail", newTab: false },
            ] as const
          ).map(({ name, label, newTab }) => (
            <Button
              key={name}
              component="a"
              variant="outline"
              size="compact"
              href={targets[name]}
              aria-label={translate(label)}
              {...newTabProps(newTab)}
            >
              {translate(`ref.${name}`)}
            </Button>
          ))}
        </Group>
      </div>
    );
  }

  return (
    <Stack gap="md" className={dialog.fields}>
      <p className={`${dialog.note} ${text.body} ${text.muted}`}>
        {translate("ref.shareDialogDescription")}
      </p>
      <Group align="flex-end" gap="sm" wrap="nowrap">
        <TextInput
          flex={1}
          type="url"
          readOnly
          label={translate("ref.referralLinkLabel")}
          value={link}
        />
        <CopyActionIcon
          label={translate("ref.copyLink")}
          copiedLabel={translate("ref.linkCopied")}
          value={link}
          onCopyError={() => toast(translate("ref.linkCopyFailed"), "error")}
        />
      </Group>
      <Textarea
        label={translate("ref.shareMessageLabel")}
        autosize
        minRows={3}
        maxRows={8}
        value={written}
        onChange={(event) => onMessage(event.currentTarget.value)}
      />
      {native ? (
        <Button fullWidth onClick={() => void shareNatively()}>
          {translate("ref.shareViaApps")}
        </Button>
      ) : (
        platforms()
      )}
      <Button fullWidth variant="outline" onClick={() => void copyToClipboard(shared)}>
        {translate("ref.copyMessage")}
      </Button>
    </Stack>
  );
}
