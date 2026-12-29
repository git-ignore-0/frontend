# Public website instructions

When checked out inside the Natural Farming Vietnam workspace, also follow `../AGENTS.md` and its task-specific rules.

- Use npm 10.9.9 and `package-lock.json`. Use Node 22.13 or later within Node 22 for local development and tests. See `package.json` for the supported toolchain versions.
- Keep Core API reads in the existing App Router loaders and BFF routes. Read site settings and Workshops from the public API. Keep auth and secrets on the server and interaction state in the UI. Treat Core's prices, quotas, and availability as authoritative.
- Build new UI from `src/ui/` and Mantine, matching the Figma file "NFV Public FE — UI Foundation". `src/ui/` is presentational: props in, callbacks out, no fetching, no global CSS, hex colors only in `src/ui/theme/tokens.ts`. `src/shell/` holds the long-lived app shell adapters, which map app state onto the `src/ui` shell components; it is not legacy, and `src/ui/` may not import it. `src/components/` and the legacy styles are waiting to be removed. Record components in the [Figma map](docs/ui-figma-map.md). Follow the [UI base guide](docs/ui-base.md) when moving a screen onto the shell.
- For each refactored screen: read its Figma frames (Wide, Narrow, every state) and list the gaps against the code, asking before any Backend change; move logic into a tested model or hook and get approval for behavior changes; use the approved `src/ui/` components; wire the screen, remove what only it used and block its legacy imports; run checks and hand over the Figma node ids for visual review.
- Reuse `src/lib/date-format.ts`, `src/lib/phone-number.ts`, and the phone field (`PhoneField` of `src/ui` on refactored screens, `PhoneInput` on the others) for matching use cases. Leave browser-based UI verification to the user unless they explicitly request it.
- Use `node --test` with the affected test files. Follow the existing checkout intent and idempotency behavior when changing order creation or recovery.
- Pushing to `dev` starts the [GitHub Actions test deployment](.github/workflows/deploy-test.yml).

[Source and behavior guide](docs/public-frontend.md) · [Development and deployment](docs/development.md)

## Before commit and push

- Before editing, inspect `git status -sb -uall`, staged and unstaged diffs. Preserve user edits and untracked files. Never discard changes or overwrite custom hooks.
- Leave verified changes in the working tree for review. Obtain explicit authorization for each action before committing, amending, pushing, merging, rebasing, opening a PR or deploying. Permission to commit never authorizes a push.
- Follow [Git checks](docs/development.md#git-checks). Verify the active hook, stage only approved changes, run `git hook run pre-commit`, inspect the resulting staged and unstaged diffs and run both whitespace checks. Never bypass hooks or weaken CI gates. Every ESLint error blocks the check. Do not add lint exceptions or expand the legacy formatting exclusions.
- Run `node --test` with focused test paths for affected behavior and callers. Update fixtures and assertions with feature changes. Run `npm run typecheck` for TypeScript changes and the relevant script tests for Git, workflow or deployment changes.
- Before an authorized push, refresh the target, review all outgoing commits and their complete diff, then follow the [Git checks](docs/development.md#git-checks) to verify the launcher and run `npm run check:commit -- origin/dev` for dev. If the manifest differs, run the script directly from HEAD. Rerun focused tests across the full outgoing range. Fix failures and repeat review if HEAD changes.
- Report the diff, actual results, risks and pending checks. Leave the full suite and build to CI unless separately requested. Never infer CI success from local checks.
