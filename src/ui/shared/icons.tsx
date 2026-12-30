import classes from "./icons.module.css";

// Tabler outline chevrons (24-unit viewBox), Figma 26:992.
const CHEVRONS = {
  up: "M6 15l6 -6l6 6",
  down: "M6 9l6 6l6 -6",
  left: "M15 6l-6 6l6 6",
  right: "M9 6l6 6l-6 6",
};

export function ChevronIcon({
  direction,
  size = 20,
}: {
  direction: keyof typeof CHEVRONS;
  size?: number;
}) {
  return (
    <svg
      className={classes.chevron}
      data-direction={direction}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={CHEVRONS[direction]} />
    </svg>
  );
}

// Tabler outline header icons (24-unit viewBox), Figma 33:1350. The colour comes from the parent.
function TablerIcon({
  name,
  paths,
  size = 20,
  strokeWidth = 2,
}: {
  name: string;
  paths: string[];
  size?: number;
  /** In viewBox units: the Figma stroke in px times 24 / size. */
  strokeWidth?: number;
}) {
  return (
    <svg
      data-icon={name}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}

const SHOPPING_BAG = [
  "M6.331 8h11.338a2 2 0 0 1 1.977 2.304l-1.255 8.152a3 3 0 0 1 -2.966 2.544h-6.852a3 3 0 0 1 -2.965 -2.544l-1.255 -8.152a2 2 0 0 1 1.977 -2.304z",
  "M9 11v-5a3 3 0 0 1 6 0v5",
];
const USER = ["M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0", "M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"];
const MENU = ["M4 6h16", "M4 12h16", "M4 18h16"];

export const ShoppingBagIcon = () => <TablerIcon name="shopping-bag" paths={SHOPPING_BAG} />;
export const UserIcon = () => <TablerIcon name="user" paths={USER} />;
export const MenuIcon = () => <TablerIcon name="menu-2" paths={MENU} />;

const MESSAGE = [
  "M3 20l1.3 -3.9c-2.324 -3.437 -1.426 -7.872 2.1 -10.374c3.526 -2.501 8.59 -2.296 11.845 .48c3.255 2.777 3.695 7.266 1.029 10.501c-2.666 3.235 -7.615 4.215 -11.574 2.293l-4.7 1",
];
const QUOTE = [
  "M10 11h-4a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1h3a1 1 0 0 1 1 1v6c0 2.667 -1.333 4.333 -4 5",
  "M19 11h-4a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1h3a1 1 0 0 1 1 1v6c0 2.667 -1.333 4.333 -4 5",
];
export const MessageIcon = () => <TablerIcon name="message-circle" paths={MESSAGE} />;
export const QuoteIcon = ({ size }: { size: number }) => (
  <TablerIcon name="quote" paths={QUOTE} size={size} />
);

const EXTERNAL = [
  "M12 6h-6a2 2 0 0 0 -2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-6",
  "M11 13l9 -9",
  "M15 4h5v5",
];
export const ExternalIcon = () => <TablerIcon name="external-link" paths={EXTERNAL} size={16} />;

// Tabler outline icons of the Store controls, Figma 33:1390 and 33:1573.
const SEARCH = ["M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0", "M21 21l-6 -6"];
const ADJUSTMENTS = [
  "M12 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
  "M4 6h8",
  "M16 6h4",
  "M6 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
  "M4 12h2",
  "M10 12h10",
  "M15 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
  "M4 18h11",
  "M19 18h1",
];
export const SearchIcon = () => <TablerIcon name="search" paths={SEARCH} />;
export const AdjustmentsIcon = () => (
  <TablerIcon name="adjustments-horizontal" paths={ADJUSTMENTS} />
);

// Tabler outline icons of the shared components (1b), paths taken from the Figma exports.
const REFRESH = [
  "M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4",
  "M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4",
];
const COPY = [
  "M8 10a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z",
  "M16 8v-2a2 2 0 0 0 -2 -2h-8a2 2 0 0 0 -2 2v8a2 2 0 0 0 2 2h2",
];
const CHECK = ["M5 12l4 4l10 -10"];
const X = ["M18 6l-12 12", "M6 6l12 12"];
const STATUS = {
  inbox: [
    "M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z",
    "M4 13h3l3 3h4l3 -3h3",
  ],
  "alert-circle": ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M12 8v4", "M12 16h.01"],
  "search-off": [
    "M5.039 5.062a7 7 0 0 0 9.91 9.89m1.584 -2.434a7 7 0 0 0 -9.038 -9.057",
    "M3 3l18 18",
  ],
  lock: [
    "M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2z",
    "M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0",
    "M8 11v-4a4 4 0 1 1 8 0v4",
  ],
  "wifi-off": [
    "M12 18h.01",
    "M9.172 15.172a4 4 0 0 1 5.656 0",
    "M6.343 12.343a8 8 0 0 1 3.864 -2.14m4.163 .155a8 8 0 0 1 3.287 2.057",
    "M3.515 9.515a12 12 0 0 1 3.544 -2.455m3.101 -.92a12 12 0 0 1 10.325 3.374",
    "M3 3l18 18",
  ],
};

export type StatusIconName = keyof typeof STATUS;

// Figma draws these 1.75 units wide at both sizes (26 and 20).
export const StatusIcon = ({ name, size }: { name: StatusIconName; size: number }) => (
  <TablerIcon name={name} paths={STATUS[name]} size={size} strokeWidth={1.75} />
);
export const RefreshIcon = () => <TablerIcon name="refresh" paths={REFRESH} strokeWidth={2.16} />;
export const CopyIcon = () => <TablerIcon name="copy" paths={COPY} size={18} strokeWidth={2.4} />;
export const CheckIcon = ({ size, strokeWidth }: { size: number; strokeWidth: number }) => (
  <TablerIcon name="check" paths={CHECK} size={size} strokeWidth={strokeWidth} />
);
export const CloseIcon = ({ size = 16, strokeWidth = 2.5 }) => (
  <TablerIcon name="x" paths={X} size={size} strokeWidth={strokeWidth} />
);

// Tabler outline icons of the account menu, Figma 8:505; also the gift of GiftItem 396:318.
const ACCOUNT = {
  orders: { name: "shopping-bag", paths: SHOPPING_BAG },
  profile: { name: "user", paths: USER },
  address: {
    name: "map-pin",
    paths: [
      "M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0",
      "M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0z",
    ],
  },
  csa: {
    name: "leaf",
    paths: [
      "M5 21c.5 -4.5 2.5 -8 7 -10",
      "M9 18c6.218 0 10.5 -3.288 11 -12v-2h-4.014c-9 0 -11.986 4 -12 9c0 1 0 3 2 5h3z",
    ],
  },
  coins: {
    name: "coins",
    paths: [
      "M9 14c0 1.657 2.686 3 6 3s6 -1.343 6 -3s-2.686 -3 -6 -3s-6 1.343 -6 3",
      "M9 14v4c0 1.656 2.686 3 6 3s6 -1.344 6 -3v-4",
      "M3 6c0 1.072 1.144 2.062 3 2.598s4.144 .536 6 0c1.856 -.536 3 -1.526 3 -2.598c0 -1.072 -1.144 -2.062 -3 -2.598s-4.144 -.536 -6 0c-1.856 .536 -3 1.526 -3 2.598",
      "M3 6v10c0 .888 .772 1.45 2 2",
      "M3 11c0 .888 .772 1.45 2 2",
    ],
  },
  rewards: {
    name: "star",
    paths: [
      "M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z",
    ],
  },
  redeem: {
    name: "gift",
    paths: [
      "M3 9a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1z",
      "M12 8v13",
      "M19 12v7a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-7",
      "M7.5 8a2.5 2.5 0 0 1 0 -5a4.8 8 0 0 1 4.5 5a4.8 8 0 0 1 4.5 -5a2.5 2.5 0 0 1 0 5",
    ],
  },
  referral: {
    name: "users",
    paths: [
      "M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0",
      "M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2",
      "M16 3.13a4 4 0 0 1 0 7.75",
      "M21 21v-2a4 4 0 0 0 -3 -3.85",
    ],
  },
  logout: {
    name: "logout",
    paths: [
      "M14 8v-2a2 2 0 0 0 -2 -2h-7a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2 -2v-2",
      "M9 12h12l-3 -3",
      "M18 15l3 -3",
    ],
  },
};

export type AccountNavIcon = keyof typeof ACCOUNT;

export const AccountIcon = ({ icon, size }: { icon: AccountNavIcon; size?: number }) => (
  <TablerIcon {...ACCOUNT[icon]} size={size} />
);

// Stepper strokes of Figma 7:46: 12 long and 1.5 wide in a 16px box.
function StepperIcon({ name, path }: { name: string; path: string }) {
  return (
    <svg
      data-icon={name}
      width={16}
      height={16}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}

export const MinusIcon = () => <StepperIcon name="minus" path="M2 8h12" />;
export const PlusIcon = () => <StepperIcon name="plus" path="M2 8h12M8 2v12" />;
