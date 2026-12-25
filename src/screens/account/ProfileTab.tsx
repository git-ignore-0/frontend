"use client";

import { Button } from "@mantine/core";
import { siteAccountHref } from "@/auth/site-auth";
import { copyText } from "@/data/account-copy";
import { formatVietnamPhone } from "@/lib/phone-number";
import { profileBirthDate } from "@/screens/profile-presentation";
import { useNFV } from "@/state/NFVContext";
import { ProfileDetails } from "@/ui/commerce/account/ProfileDetails";
import { SectionHeading } from "@/ui/shared/SectionHeading";

/** The customer's profile. It is read-only here: the edit link opens the main site's form. */
export function ProfileTab() {
  const { data, ui } = useNFV();
  const { locale } = ui;
  const { name, phone, dateOfBirth, email } = data.profile;
  const item = (key: string, value: string | null, missingKey = "common.na") => ({
    label: copyText(locale, `profile.${key}`),
    value: value || copyText(locale, missingKey),
    missing: !value,
  });
  return (
    <>
      <SectionHeading
        title={copyText(locale, "profile.title")}
        action={
          <Button
            component="a"
            variant="outline"
            miw={100}
            href={siteAccountHref(locale, `/account/${locale}?tab=profile`)}
          >
            {copyText(locale, "profile.edit")}
          </Button>
        }
      />
      <ProfileDetails
        items={[
          item("name", name),
          item("phone", formatVietnamPhone(phone)),
          item("birthDate", profileBirthDate(dateOfBirth, locale)),
          item("email", email, "profile.noEmail"),
        ]}
      />
    </>
  );
}
