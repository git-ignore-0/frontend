# UI base and moving a screen onto it

The public site renders every screen inside one shell. [`app/NFVClientApp.tsx`](../app/NFVClientApp.tsx) wraps the screen switch in `AppShell` with the site header, footer and toast. Screens that are not refactored yet keep their old type and their own `<main>`.

## Where things live

| Folder                                                | Holds                                                                                                                                                                                                                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`src/ui/`](../src/ui/)                               | Presentational components and the Mantine theme. Props in, callbacks out, every visible string from props. Imports only `src/lib`, Mantine and itself.                                                                                                              |
| [`src/ui/theme/tokens.ts`](../src/ui/theme/tokens.ts) | Every colour, and every size used by more than one rule; a few one-off sizes are still raw `rem` in modules. [`theme.ts`](../src/ui/theme/theme.ts) turns tokens into kebab-case `--nfv-*` variables; any other `--nfv-*` name is legacy or local to one component. |
| [`src/shell/`](../src/shell/)                         | App shell adapters: they map app state onto `src/ui` shell components (`SiteHeader`, `SiteFooter`) and list the legacy screens (`legacy-screens.ts`). `RouteErrorPage` is the error page of a route that shows one item.                                            |
| [`src/data/`](../src/data/)                           | Copy as `Record<Locale, …>` in `<area>-copy.ts`, and mappings such as `toLinkItem`.                                                                                                                                                                                 |
| [`src/lib/`](../src/lib/)                             | Pure helpers that `src/ui` may import.                                                                                                                                                                                                                              |
| `app/styles/`                                         | Legacy CSS in the `legacy` layer, plus `base.css` (Figma body text and colours) and `legacy-bridge.css` (old colour names pointing at the tokens). Layer order: `base < legacy < bridge < mantine`; CSS modules sit outside layers.                                 |

## Moving a screen onto the base

One change does all five parts:

1. Remove the screen from `LEGACY_TYPE_SCREENS` in [`src/shell/legacy-screens.ts`](../src/shell/legacy-screens.ts). The shell then renders `<main>` and drops `.nfv-legacy-type` for it.
2. Delete the screen's own `<main>`.
3. Wrap its content in `<PageContainer spacing="page">`.
4. Delete the legacy CSS only this screen used, including its sticky offsets.
5. Add the screen's files, its route error page included, to the `refactoredScreen` entry in [`eslint.config.mjs`](../eslint.config.mjs), so they cannot import legacy components again.

Do not add `nfv-legacy-type` anywhere new. Account uses it inside its frame until its tabs are refactored (below). When the list is empty, delete `legacyShellProps`, the `contentAs` and `contentClassName` props of `AppShell`, and the legacy layers.

## Moving an account tab onto the base

Account is on the shell, inside [`AccountFrame`](../src/ui/commerce/account/AccountFrame.tsx), but some tabs still show the old UI. `LEGACY_ACCOUNT_TABS` in [`src/shell/legacy-screens.ts`](../src/shell/legacy-screens.ts) lists them, and `legacyAccountTabClass` gives their panes the old type and the `account-tab-<tab>` class. To move a tab:

1. Remove it from `LEGACY_ACCOUNT_TABS`. The tab then draws its own title.
2. Build it from `src/ui`. The frame already gives the page container, the `main` and the only `h1`, so titles start at `h2`.
3. Keep its `active` prop. It is false behind another tab and behind the narrow hub, where a tab must not refresh or show a dialog. Only `AccountSignedIn` decides it, from whether the sidebar is displayed; do not test the viewport width.
4. Delete the legacy CSS only this tab used, and add its files to `refactoredScreen`.

A tab's list loads on by itself: end it with [`LoadMoreFooter`](../src/screens/account/LoadMoreFooter.tsx), and pass `visible={active}` so that a list off screen does not load.

A view below a tab (the history of gifts and referrals, one order) is an `AccountSubView`: add its kind in `src/types.ts` and its URL in [`src/lib/account-navigation.ts`](../src/lib/account-navigation.ts), render it in `renderSubView` of `AccountSignedIn`, and open it with `openSubView`. [`AccountLevels`](../src/screens/account/AccountLevels.tsx) keeps the tab mounted behind it and restores its scroll position and focus; give the control that opens the view `data-opens-sub-view` when a customer can reach the view by its address. The view draws an `h2` with `tabIndex={-1}`, which gets the focus.

When the list is empty, delete it with `legacyAccountTabClass` and the pane rules at the end of `app/styles/96-account-benefits.css`.

## Conventions

- **Links:** every link list takes `LinkItem[]` and renders `ExternalAwareLink` from [`src/ui/shared/links.tsx`](../src/ui/shared/links.tsx). Adapters build items with `toLinkItem`. Never write `target="_blank"` by hand.
- **Props:** content strings are top-level props; accessible names and captions go in one `labels` object once there are two or more. `src/ui` has no fallback text and never recognises app ids: active state arrives as a boolean or an enum.
- **Copy:** no inline `locale === "vi" ? … : …` in adapters or `app/`; put it in `src/data/<area>-copy.ts`.
- **Tokens:** a size used by more than one rule, every colour, and every z-index that stacks against other components (the shell, overlays, toasts) comes from `tokens.ts` through a generated variable. A colour derived from a token is generated in `theme.ts`, and a local `z-index: 1` that only orders layers inside one component is fine. Do not add a token nothing uses. Comments name the token, not the pixel value.
- **Responsive:** `src/ui` switches layout only with `@container nfv (max-width: 767px)` and `(max-width: 1279px)`. `AppShell`'s header slot and `PageContainer` are the containers; never put a container on the shell root or `main`, because it would trap `position: fixed`. `@media` is allowed only for something portalled outside every container, with a comment saying so (`ToastRegion`), and for `(pointer: coarse)`, which a container cannot tell (the text size of fields in `TextInput.module.css`, and the room for it).
- **Sticky offsets:** use `calc(var(--nfv-header-height) + gap)`, and `--nfv-header-height-narrow` below 768px.
- **Tests:** test behaviour with jsdom through [`tests/helpers/`](../tests/helpers/), test models and adapter mappings as functions, and keep guard tests that scan all modules. Do not regex source files, compare whole HTML strings, or snapshot whole CSS rules, except a rule that is a contract (for example the shell's containment rules). New helpers go in `tests/helpers/`.

## Drawers and modals

Mantine's `Drawer` and `Modal` take `zIndex.overlay` from the theme, below the toast. They are portalled outside every container, so their own CSS switches width with `@media` and says so. The theme (`Overlay.module.css`) makes the body scroll below a header that stays, inside the round corners; do not give the content box a scroll of its own. A drawer that holds `src/ui` content makes the scrolling part of its body an `nfv` query container (`BottomSheet`, `SidePanel`). Drawers share the title style in `src/ui/shared/Drawer.module.css`, and side drawers also take its header row; modals get theirs from the theme. A pane that stays mounted while hidden closes its dialog when it is hidden. The cart and the bottom sheet take the Figma close button from `drawerCloseButton`.

Every page shows a thin scrollbar, even a short one, so nothing moves between two pages (`app/styles/base.css`). Every dialog locks the page with `react-remove-scroll`, Mantine's own lock: it hides the scrollbar and puts its width on `body` as a margin. Keep the overflow on `body`: on `html` the lock would not hide the scrollbar and `vw` would depend on it, and no backdrop can cover a `scrollbar-gutter`. An element fixed to the right edge adds `var(--removed-body-scroll-bar-size, 0px)` to its `right`, or it moves when a dialog opens.

The legacy overlays still use `useOverlayDialog`, which inerts exactly two levels below `.nfv-app`. Before adding any wrapper element inside `AppShell`, make it inert every ancestor level, or the header and footer stay focusable behind those dialogs.
