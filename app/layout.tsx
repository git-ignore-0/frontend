import type { Metadata, Viewport } from "next";
import {headers} from "next/headers";
import {ColorSchemeScript, mantineHtmlProps} from "@mantine/core";
import {SITE_ORIGIN} from "@/config/site-brand";
import {NfvMantineProvider} from "@/ui/foundation/NfvMantineProvider";
// Declares the cascade layer order, so it must stay the first stylesheet.
import "./styles/app.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/noto-sans/wght.css";
import "@fontsource-variable/noto-serif/wght.css";
import "@mantine/core/styles/default-css-variables.layer.css";
import "@mantine/core/styles/global.layer.css";
import "@mantine/core/styles/ScrollArea.layer.css";
import "@mantine/core/styles/UnstyledButton.layer.css";
import "@mantine/core/styles/Paper.layer.css";
import "@mantine/core/styles/Overlay.layer.css";
import "@mantine/core/styles/Loader.layer.css";
import "@mantine/core/styles/ActionIcon.layer.css";
import "@mantine/core/styles/CloseButton.layer.css";
import "@mantine/core/styles/ModalBase.layer.css";
import "@mantine/core/styles/Button.layer.css";
import "@mantine/core/styles/Input.layer.css";
import "@mantine/core/styles/Popover.layer.css";
import "@mantine/core/styles/Combobox.layer.css";
import "@mantine/core/styles/Group.layer.css";
import "@mantine/core/styles/Stack.layer.css";
import "@mantine/core/styles/Divider.layer.css";
import "@mantine/core/styles/Breadcrumbs.layer.css";
import "@mantine/core/styles/NumberInput.layer.css";
import "@mantine/core/styles/InlineInput.layer.css";
import "@mantine/core/styles/Checkbox.layer.css";
import "@mantine/core/styles/Slider.layer.css";
import "@mantine/core/styles/Badge.layer.css";
import "@mantine/core/styles/Radio.layer.css";
import "@mantine/core/styles/RadioIndicator.layer.css";
import "@mantine/core/styles/Switch.layer.css";
import "@mantine/core/styles/Drawer.layer.css";
import "@mantine/core/styles/Modal.layer.css";
import "@mantine/core/styles/Image.layer.css";
import "@mantine/core/styles/ThemeIcon.layer.css";
import "@mantine/core/styles/Skeleton.layer.css";
import "@mantine/core/styles/Progress.layer.css";
import "@mantine/core/styles/Tooltip.layer.css";
import "@mantine/core/styles/Notification.layer.css";
import "@mantine/core/styles/VisuallyHidden.layer.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: "Natural Farming Vietnam",
  description: "Natural Farming Vietnam – Sự sống bắt đầu từ đất sống.",
};
export const viewport: Viewport = { themeColor: "#f7f6ef" };

export default async function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  const locale=(await headers()).get("x-nfv-locale")==="en"?"en":"vi";
  return <html lang={locale} {...mantineHtmlProps}>
    <head><ColorSchemeScript forceColorScheme="light"/></head>
    <body><NfvMantineProvider>{children}</NfvMantineProvider></body>
  </html>;
}
