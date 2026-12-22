# Public website development and deployment

Run local commands from the `frontend/` repository with the Node 22 version in `.nvmrc` and npm 10.9.9. The Node 20 Passenger build uses the same npm version from the [package manifest](../package.json).

## Local development

```bash
test -f .env.local || cp .env.example .env.local
npm ci
```

Follow [Git checks](#git-checks) to enable the hook before your first commit.

Fill in `.env.local` using the [example configuration](../.env.example).

- Set `AUTH_ORIGIN` and `CONTENT_API_ORIGIN` to the Core origin. Register `http://localhost:3000/api/auth/callback` as the OAuth client callback and enter the client ID and secret. Create a `PUBLIC_SESSION_SECRET` of at least 32 characters.
- Set a `CONTENT_REVALIDATE_SECRET` of at least 32 characters that matches `CONTENT_FRONTEND_REVALIDATE_SECRET` in Core. To run the full stack, see `docs/development-deployment.md` in the workspace repository.
- Find logos and editorial images in [`public/images/`](../public/images/). Set `NEXT_PUBLIC_SITE_ORIGIN` to use the current environment's origin for absolute URLs in metadata and share links.
- For order lookup and Share Link, configure `STORE_BFF_SHARED_SECRET` and `STORE_CLIENT_IP_HEADER` together. Use a secret of at least 32 characters that matches Core, and choose a header your trusted proxy always overwrites with a single client IP address. If both settings are empty, Core rate limits by the frontend's IP. An incomplete configuration or invalid IP returns 503. See the [Store proxy configuration](../src/store/store-proxy-identity.ts).

Run `npm run dev` and open `http://localhost:3000`. Deployed environments use HTTPS so Secure session cookies work. Keep `PUBLIC_SITE_ORIGIN` and the OAuth callback aligned with the actual origin.

## Git checks

Run `git status -sb -uall`, `git diff` and `git diff --cached` before editing. Check `git config --show-origin --get core.hooksPath` and inspect the active hooks directory (default `.git/hooks`). With no custom hooks, run `npm run hooks:install` once per clone and verify the path is `.githooks`. Otherwise integrate [pre-commit](../.githooks/pre-commit) into the existing hook.

After review and authorization, stage only the intended files. Run the following checks and inspect the formatted result before committing.

```bash
git hook run pre-commit
git status --short
git diff
git diff --cached
git diff --check
git diff --cached --check
```

The hook stops if a staged path or tool configuration has `assume-unchanged` or `skip-worktree` set. Inspect those flags with `git ls-files -v`. Review unstaged or untracked configuration before continuing, including nested lint and formatting rules. Keep unrelated edits separate.

The hook uses lint-staged to format eligible staged files and lint JS and TS. It hides unstaged hunks in partially staged files and treats bracketed paths literally. Avoid editing files while it runs. If restoring local changes conflicts, inspect the diffs and lint-staged backup before retrying. Run `bash tests/git-checks.test.sh` for Git tooling changes. The test uses a disposable clone.

Before a separately authorized push to dev, review all outgoing commits and rerun focused tests for the entire range. Substitute the actual remote and target for other branches.

```bash
git fetch origin
git status -sb
git log --oneline origin/dev..HEAD
git diff origin/dev...HEAD
if git show HEAD:package.json | cmp -s - package.json; then
  npm run check:commit -- origin/dev
else
  script=$(git show HEAD:scripts/check-commit.sh) && test -n "$script" && bash -c "$script" check:commit origin/dev
fi
```

npm and pnpm read the local manifest to choose a command. The fallback above also works when a local edit changes that command. Both paths load the script from HEAD. A missing or empty committed script is an error.

[check:commit](../scripts/check-commit.sh) defaults to the upstream branch. It checks whitespace from the merge base to HEAD, then checks tracked HEAD files, including those marked `export-ignore`, using a temporary Git index outside the checkout. Local Git line-ending settings do not change the snapshot. The snapshot uses a fresh locked install without lifecycle scripts. It may need registry access on a cache miss. Local environment files and working-tree dependencies are not copied. Code formatting and lint errors block the check. Markdown differences warn, while tool failures block it.

For dependency reviews run `npm audit` and `npm audit --omit=dev`. Compare production and development paths, affected versions and exposure before proposing targeted fixes. These reviews do not gate deployment.

## Checks

Follow the [focused checks](../AGENTS.md#before-commit-and-push) before committing or pushing.

Prettier covers new files and existing formatted files. The [ignore list](../.prettierignore) records individual legacy files because some tests match literal source text. Keep lint and tests enabled for those files. Remove entries as you migrate their tests and format the corresponding files. Do not add new exceptions for formatting failures.

Migrate one small group of related files at a time. Start with tests that compare JSX or CSS text. Check the rendered DOM, events or parsed structure before formatting the files. Run the affected tests before and after formatting, then add the migrated paths to [the format policy test](../tests/format-policy.test.mjs).

The first group covers Tracker cards and dialogs, the CSA packages hook and their related checks. Continue with these groups in order, splitting each by feature.

1. Finish Tracker models, copy and routing, then migrate the remaining CSA catalog views.
2. Cover overlays, navigation, testimonials and workshops, including keyboard interaction.
3. Migrate account and checkout flows alongside session, voucher and retry tests.
4. Migrate Store, cart and order flows alongside price, stock and recovery tests.
5. Group shared styles, route handlers and configuration by their callers. Check CSS selectors and breakpoint order before changing styles.

Markdown formatting differences produce CI warnings. Fix affected files with `npm exec -- prettier --write <file>`.

The complete check and build commands are listed below.

```bash
npm run format:check:code
npm run format:check:docs
npm run lint:ci
npm run typecheck
npm test
npm run build
```

Every ESLint error fails [the lint check](../scripts/lint-ci.mjs), including parse errors. Warnings remain visible. CI and `check:commit` run it on the full tree. The pre-commit hook passes literal staged paths, including Next.js segments such as `[locale]`. Run `npm run lint:ci -- <file>` for a focused check. The [workflow](../.github/workflows/deploy-test.yml) also lists packaging, FTPS, worker, and smoke tests.

## Test deployment

Push to `dev` or manually run the [deployment workflow](../.github/workflows/deploy-test.yml) on that branch. CI runs checks on Node 22 and builds the Passenger bundle on Node 20. The test website uses Core at `https://auth-test.naturalfarmingvietnam.com`.

### Initial hosting setup

- The test app root is `/home/forv3510/test.naturalfarmingvietnam.com`. Configure Passenger for Node 20 with `server.js` and keep `.env.local`, `.htaccess`, and `tmp/` in the app root.
- Restrict the FTPS account to the app root. Set the GitHub secrets `TEST_FTP_SERVER`, `TEST_FTP_USERNAME`, and `TEST_FTP_PASSWORD` for the [upload script with TLS verification](../scripts/deploy-test-ftps.sh).
- Install the [worker](../scripts/fe-test-deploy-worker.py) at `/home/forv3510/deploy-tools/fe-test/fe-test-deploy-worker.py`. Run the command below once, then schedule it to run every minute with cron and write logs to `/home/forv3510/deploy-tools/fe-test/worker.log`.

```bash
/home/forv3510/virtualenv/apps/nfv-core-auth-test/3.11/bin/python /home/forv3510/deploy-tools/fe-test/fe-test-deploy-worker.py
```

Verify that `tmp/nfv-deploy/worker.json` identifies `frontend-test` as the app, specifies protocol 1, and has a recent heartbeat. Requests to the queue directory over HTTP must return 403 or 404. The deployment receipt confirms that the worker requested a restart. The workflow then runs the [smoke test](../scripts/smoke-test.sh). Check OAuth in a browser as well. If a release fails, restore from backup and rerun the workflow. Keep configuration and media backups outside the FTPS directory.

### Manual packaging

After verifying the commit to deploy, run the following command with Node 20.19 or later within Node 20 to match the Passenger build. `DEPLOY_SITE_ORIGIN` must be an HTTPS origin.

```bash
DEPLOY_SITE_ORIGIN=https://test.naturalfarmingvietnam.com npm run prepare:cpanel
```

The [packaging script](../prepare-cpanel-deploy.sh) builds from `git archive HEAD`, uses `.env.local` if present, and creates `cpanel-deploy-passenger.zip`. The ZIP contains `server.js`, `.next/static`, and `public/`. Keep runtime configuration in the app root.
