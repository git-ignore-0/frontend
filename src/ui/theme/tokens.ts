// Figma tokens. The only file in src/ui that may contain hex colors.
const primary = "#244b34";
const hover = "#376c4a";
const soft = "#e9eee3";

export const nfvTokens = {
  color: {
    primary,
    hover,
    soft,
    ink: "#243629",
    muted: "#59695d",
    border: "#d6ded2",
    page: "#fafbf9",
    surface: "#ffffff",
    white: "#ffffff",
    error: "#a33e31",
    errorSoft: "#f9e9e5",
    warning: "#805b20",
    warningSoft: "#f8eed7",
    info: "#345d8a",
    infoSoft: "#e8eff7",
    disabled: "#e6e9e2",
    // Segments of the CSA quota bar (CsaQuota 7:353).
    quotaAvailable: "#669878",
    quotaReserved: "#86a7c6",
    quotaUsed: "#d6ddd8",
  },
  // Shade 6 is the Figma primary; the others only fill Mantine's 10-step scale.
  primaryScale: [
    soft,
    "#d3ddcf",
    "#b0c4af",
    "#86a68a",
    "#5d8769",
    hover,
    primary,
    "#1e3f2c",
    "#183323",
    "#11261a",
  ],
  type: {
    title: { size: 28, lineHeight: 41, weight: 600 },
    heading: { size: 20, lineHeight: 29, weight: 600 },
    subheading: { size: 18, lineHeight: 25, weight: 600 },
    compactHeading: { size: 16, lineHeight: 23, weight: 600 },
    body: { size: 14, lineHeight: 20, weight: 400 },
    label: { size: 13, lineHeight: 19, weight: 500 },
    caption: { size: 12, lineHeight: 17, weight: 400 },
    micro: { size: 11, lineHeight: 15, weight: 400 },
    // One-off Figma styles, named so they are not written as raw values (ProductCard 7:88,
    // StoreBanner 110:5440).
    productBadge: { size: 11, lineHeight: 14, weight: 400 },
    productPrice: { size: 18, lineHeight: 26, weight: 600 },
    bannerTitle: { size: 32, lineHeight: 40, weight: 600 },
    bannerTitleNarrow: { size: 22, lineHeight: 28, weight: 600 },
  },
  // Figma "Regular", "Medium" and "SemiBold"; Mantine's own medium would be 600.
  weight: { regular: 400, medium: 500, bold: 600 },
  radius: { control: 6, card: 8 },
  shadow: {
    card: "0 1px 3px rgba(26, 43, 31, 0.055), 0 3px 8px rgba(26, 43, 31, 0.067)",
    // Figma value not read yet: a slightly stronger step of `card`.
    cardHover: "0 2px 6px rgba(26, 43, 31, 0.08), 0 8px 20px rgba(26, 43, 31, 0.12)",
    notification: "0 4px 6px rgba(26, 46, 31, 0.12)",
  },
  // Warm cream washes over the banner photo, behind its copy (Figma 110:5440).
  gradient: {
    bannerWide:
      "linear-gradient(90deg, rgba(250, 247, 240, 0.6) 0%, rgba(250, 247, 240, 0.38) 36%, rgba(250, 247, 240, 0) 65%)",
    bannerNarrow:
      "linear-gradient(90deg, rgba(250, 247, 240, 0.6) 0%, rgba(250, 247, 240, 0.75) 40%, rgba(250, 247, 240, 0) 72%)",
  },
  control: { compact: 36, default: 40, large: 44, footer: 32 },
  // Every gap and padding in px. 4, 8, 12, 16 and 24 are also Mantine's spacing xs to xl; the
  // others are Figma measurements and get `--nfv-space-<px>` variables.
  space: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 20, 24, 32, 40, 64],
  layout: {
    wide: { gutter: 64, content: 1312, header: 64, pagePadding: 24, gridGap: 16 },
    narrow: { gutter: 12, header: 56, pagePadding: 16, gridGap: 8 },
    cardPadding: 12,
    drawer: { wide: 420, gutter: 16, header: 56 },
  },
  fontFamily: '"Inter Variable", "Inter", sans-serif',
} as const;
