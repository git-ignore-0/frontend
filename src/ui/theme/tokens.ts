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
  // `type` and `control`: the owner's 2026-12-24 adjustment, about 10% smaller than the first Figma
  // draft; Figma will be updated to match.
  type: {
    title: { size: 24, lineHeight: 32, weight: 600 },
    heading: { size: 18, lineHeight: 26, weight: 600 },
    subheading: { size: 16, lineHeight: 24, weight: 600 },
    compactHeading: { size: 14, lineHeight: 20, weight: 600 },
    body: { size: 13, lineHeight: 19, weight: 400 },
    label: { size: 12, lineHeight: 17, weight: 500 },
    caption: { size: 11, lineHeight: 16, weight: 400 },
    micro: { size: 11, lineHeight: 14, weight: 400 },
    // One-off Figma styles, named so they are not written as raw values (ProductCard 7:88,
    // StoreBanner 110:5440, ProductDetail 123:5490).
    productBadge: { size: 11, lineHeight: 14, weight: 400 },
    productPrice: { size: 16, lineHeight: 24, weight: 600 },
    detailPrice: { size: 30, lineHeight: 36, weight: 600 },
    detailPriceNarrow: { size: 26, lineHeight: 36, weight: 600 },
    bannerTitle: { size: 28, lineHeight: 36, weight: 600 },
    bannerTitleNarrow: { size: 20, lineHeight: 26, weight: 600 },
  },
  // Figma "Regular", "Medium" and "SemiBold"; Mantine's own medium would be 600.
  weight: { regular: 400, medium: 500, bold: 600 },
  radius: { control: 6, card: 8 },
  shadow: {
    card: "0 1px 3px rgba(26, 43, 31, 0.055), 0 3px 8px rgba(26, 43, 31, 0.067)",
    // Figma value not read yet: a slightly stronger step of `card`.
    cardHover: "0 2px 6px rgba(26, 43, 31, 0.08), 0 8px 20px rgba(26, 43, 31, 0.12)",
    // Measured on the picture of the order status list (Figma 164:6752).
    dropdown: "0 1px 3px rgba(26, 43, 31, 0.055), 0 4px 10px rgba(26, 43, 31, 0.14)",
    notification: "0 4px 6px rgba(26, 46, 31, 0.12)",
  },
  // Warm cream washes over the banner photo, behind its copy (Figma 110:5440).
  gradient: {
    bannerWide:
      "linear-gradient(90deg, rgba(250, 247, 240, 0.6) 0%, rgba(250, 247, 240, 0.38) 36%, rgba(250, 247, 240, 0) 65%)",
    bannerNarrow:
      "linear-gradient(90deg, rgba(250, 247, 240, 0.6) 0%, rgba(250, 247, 240, 0.75) 40%, rgba(250, 247, 240, 0) 72%)",
  },
  control: { compact: 30, default: 34, large: 38 },
  // Every gap and padding in px. 4, 8, 12, 16 and 24 are also Mantine's spacing xs to xl; the
  // others are Figma measurements and get `--nfv-space-<px>` variables.
  space: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 20, 24, 32, 40],
  layout: {
    // `pageTop` is the space above a page's content, `pageBottom` the space below it.
    // `sidebar`: the Store filter column and the cards in it; `accountSidebar`: AccountNavigation.
    wide: {
      gutter: 64,
      content: 1312,
      header: 56,
      pageTop: 24,
      pageBottom: 64,
      sidebar: 248,
      accountSidebar: 280,
    },
    medium: { gutter: 24 },
    narrow: { gutter: 12, header: 52, pageTop: 16, pageBottom: 40 },
    cardPadding: 12,
    toast: 340,
    // A page DataState placed on its own, in the Store results or the cart (Figma 101:3795, 58:2297).
    stateCard: 356,
    // From the edge of a row to its text in a sort list (Figma 102:5407, 102:5221).
    optionInset: 36,
    // `menu`: the site menu. Unlike the cart it holds short links, so it stays narrow.
    drawer: { wide: 420, menu: 280, gutter: 16, header: 52 },
  },
  // Stacking of the shell layers against the rest of the page. `floating`: the buttons in the corners
  // of the window. `overlay` (Drawer, Modal) also clears the legacy dialogs and stays under the toast.
  zIndex: { header: 30, floating: 45, overlay: 150, toast: 200 },
  // `busy`: products shown while their replacement loads (sorting, filtering).
  // `overlay`: the ink over the page behind a drawer or a dialog (Figma 33:1939, 379:20524).
  opacity: { busy: 0.5, overlay: 0.34 },
  // Widest frame of each smaller layout. Container queries repeat these as literals.
  breakpoint: { narrow: 767, medium: 1279 },
  fontFamily: '"Inter Variable", "Inter", sans-serif',
} as const;
