// Figma 1a overrides for native Mantine components. Theme `vars` become inline style; anything
// that depends on a state lives in the CSS modules, which are unlayered and so beat Mantine.
import {
  Badge,
  Button,
  Checkbox,
  Divider,
  Drawer,
  Modal,
  NumberInput,
  Radio,
  rem,
  Select,
  Skeleton,
  Switch,
  Textarea,
  TextInput,
  Tooltip,
} from "@mantine/core";
import badge from "./Badge.module.css";
import button from "./Button.module.css";
import checkbox from "./Checkbox.module.css";
import modal from "./Modal.module.css";
import overlay from "./Overlay.module.css";
import radio from "./Radio.module.css";
import select from "./Select.module.css";
import skeleton from "./Skeleton.module.css";
import switchClasses from "./Switch.module.css";
import textInput from "./TextInput.module.css";
import tooltip from "./Tooltip.module.css";
import { nfvTokens } from "./tokens";

const { control } = nfvTokens;

const nfv = (name: string) => `var(--nfv-${name})`;
const WHITE = "var(--mantine-color-white)";

const BUTTON_HEIGHTS: Record<string, number> = {
  compact: control.compact,
  md: control.default,
  lg: control.large,
};

type ButtonColors = { bg: string; hover: string; color: string; border?: string };

const BUTTON_VARIANTS = {
  filled: { bg: nfv("primary"), hover: nfv("hover"), color: WHITE },
  outline: { bg: nfv("surface"), hover: nfv("soft"), color: nfv("primary"), border: nfv("border") },
  light: { bg: nfv("soft"), hover: nfv("soft"), color: nfv("primary") },
  subtle: { bg: nfv("surface"), hover: nfv("soft"), color: nfv("primary") },
  // Looks like a Select: the Store's Category and Filters triggers (Narrow 33:1573).
  default: { bg: nfv("surface"), hover: nfv("soft"), color: nfv("ink"), border: nfv("border") },
} satisfies Record<string, ButtonColors>;

/** The Button variants drawn in Figma; any other falls back to `filled`, never to Mantine's look. */
export type NfvButtonVariant = keyof typeof BUTTON_VARIANTS;

const BADGE_TONES = {
  neutral: { bg: nfv("disabled"), color: nfv("muted") },
  success: { bg: nfv("soft"), color: nfv("primary") },
  warning: { bg: nfv("warning-soft"), color: nfv("warning") },
  info: { bg: nfv("info-soft"), color: nfv("info") },
  error: { bg: nfv("error-soft"), color: nfv("error") },
} satisfies Record<string, { bg: string; color: string }>;

/** The Badge tones drawn in Figma; use them through `StatusBadge`. Any other is drawn neutral. */
export type NfvBadgeTone = keyof typeof BADGE_TONES;

const isKey = <T extends object>(
  map: T,
  key: string | undefined,
): key is Extract<keyof T, string> => key !== undefined && Object.hasOwn(map, key);

/** The wash over the page behind a drawer or a dialog. */
const overlayProps = {
  color: nfvTokens.color.ink,
  backgroundOpacity: nfvTokens.opacity.overlay,
};

export const nfvComponents = {
  // Mantine's own grey would not match the Figma border.
  Divider: Divider.extend({ vars: () => ({ root: { "--divider-color": nfv("border") } }) }),
  // Mantine's own 200 would tie with the toast.
  Drawer: Drawer.extend({
    defaultProps: { zIndex: nfv("z-overlay"), overlayProps },
    classNames: overlay,
  }),
  Modal: Modal.extend({
    defaultProps: {
      zIndex: nfv("z-overlay"),
      overlayProps,
      centered: true,
      padding: "lg",
      radius: "md",
    },
    classNames: { ...overlay, ...modal },
  }),
  Button: Button.extend({
    defaultProps: {
      variant: "filled",
      size: "md",
      // Only Filled shows the loader, on the disabled background.
      loaderProps: { size: 16, color: nfv("muted") },
    },
    classNames: button,
    vars: (_theme, { variant, size }) => {
      const colors: ButtonColors = isKey(BUTTON_VARIANTS, variant)
        ? BUTTON_VARIANTS[variant]
        : BUTTON_VARIANTS.filled;
      const height = BUTTON_HEIGHTS[size ?? "md"];
      return {
        root: {
          ...(height && {
            "--button-height": rem(height),
            "--button-padding-x": rem(12),
            "--button-fz": "var(--mantine-font-size-sm)",
          }),
          "--button-bg": colors.bg,
          "--button-hover": colors.hover,
          "--button-color": colors.color,
          "--button-hover-color": colors.color,
          "--button-bd": `${rem(1)} solid ${colors.border ?? "transparent"}`,
        },
      };
    },
  }),
  TextInput: TextInput.extend({ classNames: textInput }),
  Textarea: Textarea.extend({ classNames: textInput }),
  NumberInput: NumberInput.extend({ classNames: textInput }),
  Select: Select.extend({
    defaultProps: { withCheckIcon: false },
    classNames: { ...textInput, ...select },
  }),
  Checkbox: Checkbox.extend({
    classNames: checkbox,
    vars: () => ({
      root: { "--checkbox-size": rem(18), "--checkbox-radius": "var(--mantine-radius-sm)" },
    }),
  }),
  Badge: Badge.extend({
    defaultProps: { color: "neutral" },
    classNames: badge,
    vars: (_theme, { color, size }) => {
      const tone = BADGE_TONES[isKey(BADGE_TONES, color) ? color : "neutral"];
      // `compact` is the 24px status badge of OrderCard 7:242 and BankTransferPanel 7:414.
      const compact = size === "compact";
      return {
        root: {
          "--badge-height": rem(compact ? 24 : 26),
          "--badge-padding-x": rem(compact ? 8 : 12),
          "--badge-radius": "var(--mantine-radius-sm)",
          "--badge-fz": `var(--mantine-font-size-${compact ? "xs" : "sm"})`,
          ...(compact && {
            "--badge-fw": "var(--mantine-font-weight-regular)",
            // Not `--badge-lh`: Mantine always sets that one.
            "--nfv-badge-lh": "var(--mantine-line-height-xs)",
          }),
          "--badge-bg": tone.bg,
          "--badge-color": tone.color,
        },
      };
    },
  }),
  Tooltip: Tooltip.extend({ classNames: tooltip }),
  Radio: Radio.extend({ classNames: radio }),
  Skeleton: Skeleton.extend({ classNames: skeleton }),
  Switch: Switch.extend({
    defaultProps: { withThumbIndicator: false },
    classNames: switchClasses,
    vars: () => ({
      root: {
        "--switch-width": rem(40),
        "--switch-height": rem(22),
        "--switch-thumb-size": rem(16),
        "--switch-track-label-padding": rem(3),
        "--switch-radius": rem(11),
      },
    }),
  }),
};
