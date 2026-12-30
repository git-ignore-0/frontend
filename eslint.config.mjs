import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const UI_IMPORTS = "src/ui chỉ dùng Mantine, src/ui và src/lib";
const uiPatterns = [
  // Of the "@/" aliases only src/ui and src/lib are allowed.
  {regex: "^@/(?!(ui|lib)(/|$))", message: UI_IMPORTS},
  // Relative ways out. `account` and `store` are also src/ui/commerce folders, so one "../" may mean those.
  {regex: "^(\\.\\./)+(src/)?(components|screens|shell|state|context|auth|hooks|data|config|types)(/|\\.|$)", message: UI_IMPORTS},
  {regex: "^(\\.\\./){2,}(src/)?(account|store)(/|$)", message: UI_IMPORTS},
];
const uiRule = patterns => ({rules: {"no-restricted-imports": ["error", {patterns}]}});
// Screens moved onto src/ui use no legacy component.
const SCREEN_IMPORTS = "Màn đã refactor chỉ dùng src/ui, không dùng component cũ";
const refactoredScreen = uiRule([
  {regex: "^@/components(/|$)", message: SCREEN_IMPORTS},
  {regex: "^(\\.\\./)+(src/)?components(/|$)", message: SCREEN_IMPORTS},
]);

export default defineConfig([...nextVitals, ...nextTypescript, globalIgnores([".next/**", "out/**", "cpanel-deploy/**", "next-env.d.ts"]),
  {files: ["src/ui/**", "app/ui-preview/**"], ...uiRule(uiPatterns)},
  // From a file directly in src/ui, one "../" already reaches the legacy src/account and src/store.
  {files: ["src/ui/*"], ...uiRule([...uiPatterns, {regex: "^\\.\\./(account|store)(/|$)", message: UI_IMPORTS}])},
  // `[[]` is a literal "[" in a file pattern, for the route folders.
  {files: ["src/screens/Account.tsx", "src/screens/account/AccountGuest.tsx", "src/screens/account/OrderLookup.tsx", "src/screens/account/AccountSignedIn.tsx", "src/screens/account/OrdersTab.tsx", "src/screens/account/LoadMoreFooter.tsx", "src/screens/account/AccountLevels.tsx", "src/screens/store/StoreOrderDetail.tsx", "src/screens/store/OrderDetailView.tsx", "src/screens/store/CancelOrderDialog.tsx", "src/screens/store/ReturnRequest.tsx", "src/screens/store/PageUpgrade.tsx", "src/screens/store/SharedStoreOrderEntry.tsx", "src/screens/account/ProfileTab.tsx", "src/screens/account/AddressTab.tsx", "src/screens/account/AddressEditor.tsx", "src/screens/account/CoinsTab.tsx", "src/screens/account/RewardsTab.tsx", "src/screens/account/RedeemTab.tsx", "src/screens/account/GiftDialog.tsx", "src/screens/account/ReferralsTab.tsx", "src/screens/account/ReferralShare.tsx", "src/screens/account/AccountBalance.tsx", "src/screens/account/BenefitSection.tsx", "src/screens/account/useListFooter.tsx", "src/screens/Checkout.tsx", "src/screens/store/checkout/*.tsx", "src/screens/Store.tsx", "src/screens/store/ProductDetail.tsx", "src/screens/store/CartDrawer.tsx", "src/screens/tracker/*.tsx", "src/screens/workshops/*.tsx", "src/screens/testimonials/*.tsx", "app/store/[[]segment]/[[]locale]/error.tsx", "app/workshops/[[]segment]/[[]locale]/error.tsx"], ...refactoredScreen},
]);
