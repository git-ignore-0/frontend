import { createTheme, rem, type CSSVariablesResolver } from "@mantine/core";
import { nfvComponents } from "./components";
import { nfvTokens } from "./tokens";

const {
  color,
  primaryScale,
  type,
  weight,
  radius,
  control,
  shadow,
  gradient,
  space,
  zIndex,
  opacity,
  fontFamily,
} = nfvTokens;
const { wide, medium, narrow, drawer, cardPadding, toast, stateCard, optionInset } =
  nfvTokens.layout;

const fontSize = ({ size }: { size: number }) => rem(size);
const lineHeight = (text: { size: number; lineHeight: number }) =>
  String(text.lineHeight / text.size);

/** The space between things on Mantine's scale, in px: theme spacing and `--mantine-spacing-*`. */
const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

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
  spacing: Object.fromEntries(Object.entries(SPACING).map(([size, px]) => [size, rem(px)])),
  colors: { nfv: primaryScale },
  primaryColor: "nfv",
  primaryShade: 6,
  components: nfvComponents,
});

// Every generated variable is kebab-case and comes only from this file. Any other `--nfv-*` name
// belongs to the legacy styles or is local to one component.
const cssName = (key: string) => key.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`);

/** One `--nfv-<prefix><key>` variable per entry. */
function cssVariables<T>(prefix: string, values: Record<string, T>, value: (token: T) => string) {
  return Object.fromEntries(
    Object.entries(values).map(([key, token]) => [`--nfv-${prefix}${cssName(key)}`, value(token)]),
  );
}

const asIs = (value: string) => value;

const colorVariables = cssVariables("", color, asIs);
// White is Mantine's own `--mantine-color-white`.
delete colorVariables["--nfv-white"];

/** One `font` shorthand per text style, so a rule names the style instead of repeating its values. */
const fontVariables = cssVariables(
  "font-",
  type,
  (text) => `${text.weight} ${rem(text.size)}/${lineHeight(text)} var(--mantine-font-family)`,
);

const MANTINE_SPACING: readonly number[] = Object.values(SPACING);
const spaceVariables = Object.fromEntries(
  space.filter((px) => !MANTINE_SPACING.includes(px)).map((px) => [`--nfv-space-${px}`, rem(px)]),
);

export const nfvCssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {
    ...colorVariables,
    ...fontVariables,
    ...spaceVariables,
    ...cssVariables("control-", control, rem),
    "--nfv-content-max": rem(wide.content),
    "--nfv-sidebar-width": rem(wide.sidebar),
    "--nfv-account-sidebar-width": rem(wide.accountSidebar),
    "--nfv-gutter-wide": rem(wide.gutter),
    "--nfv-gutter-medium": rem(medium.gutter),
    "--nfv-gutter-narrow": rem(narrow.gutter),
    "--nfv-header-height": rem(wide.header),
    "--nfv-header-height-narrow": rem(narrow.header),
    "--nfv-header-height-drawer": rem(drawer.header),
    "--nfv-page-top-wide": rem(wide.pageTop),
    "--nfv-page-top-narrow": rem(narrow.pageTop),
    "--nfv-page-bottom-wide": rem(wide.pageBottom),
    "--nfv-page-bottom-narrow": rem(narrow.pageBottom),
    "--nfv-drawer-gutter": rem(drawer.gutter),
    "--nfv-drawer-width": rem(drawer.wide),
    "--nfv-menu-width": rem(drawer.menu),
    "--nfv-card-padding": rem(cardPadding),
    "--nfv-toast-width": rem(toast),
    "--nfv-state-card-width": rem(stateCard),
    "--nfv-option-inset": rem(optionInset),
    ...cssVariables("z-", zIndex, String),
    ...cssVariables("opacity-", opacity, String),
    // The primary deepened for the public footer.
    "--nfv-footer-background": "color-mix(in srgb, var(--nfv-primary) 86%, black)",
    // Behind a photo that fills the screen: dark, so that the photo is the only bright thing.
    "--nfv-viewer-background": "color-mix(in srgb, var(--nfv-ink) 40%, black)",
    // The keyboard focus ring of every element that is not a Mantine control.
    "--nfv-focus-ring": "2px solid var(--nfv-primary)",
    ...cssVariables("shadow-", shadow, asIs),
    ...cssVariables("", gradient, asIs),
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
