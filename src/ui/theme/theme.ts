import { createTheme, rem, type CSSVariablesResolver } from "@mantine/core";
import { nfvComponents } from "./components";
import { nfvTokens } from "./tokens";

const { color, primaryScale, type, weight, radius, control, shadow, gradient, space, fontFamily } =
  nfvTokens;

const fontSize = ({ size }: { size: number }) => rem(size);
const lineHeight = (text: { size: number; lineHeight: number }) =>
  String(text.lineHeight / text.size);

const heading = (text: { size: number; lineHeight: number }) => ({
  fontSize: rem(text.size),
  lineHeight: lineHeight(text),
});

export const nfvTheme = createTheme({
  fontFamily,
  fontWeights: {
    regular: String(weight.regular),
    medium: String(weight.medium),
    bold: String(weight.bold),
  },
  headings: {
    fontFamily,
    fontWeight: String(type.title.weight),
    sizes: {
      h1: heading(type.title),
      h2: heading(type.heading),
      h3: heading(type.subheading),
      h4: heading(type.compactHeading),
      h5: heading(type.label),
      h6: heading(type.caption),
    },
  },
  fontSizes: {
    xs: fontSize(type.caption),
    sm: fontSize(type.label),
    md: fontSize(type.body),
    lg: fontSize(type.heading),
    xl: fontSize(type.title),
  },
  lineHeights: {
    xs: lineHeight(type.caption),
    sm: lineHeight(type.label),
    md: lineHeight(type.body),
    lg: lineHeight(type.heading),
    xl: lineHeight(type.title),
  },
  radius: { sm: rem(radius.control), md: rem(radius.card) },
  defaultRadius: "sm",
  // Mantine leaves the arrow cursor on buttons by default.
  cursorType: "pointer",
  spacing: { xs: rem(4), sm: rem(8), md: rem(12), lg: rem(16), xl: rem(24) },
  colors: { nfv: primaryScale },
  primaryColor: "nfv",
  primaryShade: 6,
  components: nfvComponents,
});

const colorVariables = Object.fromEntries(
  Object.entries(color)
    .filter(([name]) => name !== "white")
    .map(([name, value]) => [`--nfv-${name}`, value]),
);

/** One `font` shorthand per text style, so a rule names the style instead of repeating its values. */
const fontVariables = Object.fromEntries(
  Object.entries(type).map(([name, text]) => [
    `--nfv-font-${name}`,
    `${text.weight} ${rem(text.size)}/${lineHeight(text)} var(--mantine-font-family)`,
  ]),
);

const MANTINE_SPACING: readonly number[] = [4, 8, 12, 16, 24];
const spaceVariables = Object.fromEntries(
  space.filter((px) => !MANTINE_SPACING.includes(px)).map((px) => [`--nfv-space-${px}`, rem(px)]),
);

export const nfvCssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {
    ...colorVariables,
    ...fontVariables,
    ...spaceVariables,
    "--nfv-controlMd": rem(control.default),
    // The keyboard focus ring of every element that is not a Mantine control.
    "--nfv-focus-ring": "2px solid var(--nfv-primary)",
    "--nfv-shadowCard": shadow.card,
    "--nfv-shadowCardHover": shadow.cardHover,
    "--nfv-bannerWide": gradient.bannerWide,
    "--nfv-bannerNarrow": gradient.bannerNarrow,
    "--nfv-shadowNotification": shadow.notification,
  },
  // Mantine's own state colours, so every native component follows Figma.
  light: {
    "--mantine-color-text": color.ink,
    "--mantine-color-placeholder": color.muted,
    "--mantine-color-error": color.error,
    "--mantine-color-disabled": color.disabled,
    "--mantine-color-disabled-color": color.muted,
    "--mantine-color-disabled-border": color.border,
    "--mantine-color-default-border": color.border,
  },
  dark: {},
});
