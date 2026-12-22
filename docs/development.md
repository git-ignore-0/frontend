# Public website development and deployment

Run local commands from the `frontend/` repository with the Node 22 version in `.nvmrc` and npm 10.9.9. See the [package manifest](../package.json).

## Local development

```bash
test -f .env.local || cp .env.example .env.local
npm ci
npm run hooks:install
```

Run the hook installer once per clone. It sets the local `core.hooksPath` to `.githooks`. If you have custom hooks, integrate `.githooks/pre-commit` with them instead. The hook formats eligible staged files, lints staged JavaScript and TypeScript against the CI baseline and checks staged whitespace.

Fill in `.env.local` using the [example configuration](../.env.example).

- Set `AUTH_ORIGIN` and `CONTENT_API_ORIGIN` to the Core origin. Register `http://localhost:3000/api/auth/callback` as the OAuth client callback and enter the client ID and secret. Create a `PUBLIC_SESSION_SECRET` of at least 32 characters.
- Set a `CONTENT_REVALIDATE_SECRET` of at least 32 characters that matches `CONTENT_FRONTEND_REVALIDATE_SECRET` in Core. To run the full stack, see `docs/development-deployment.md` in the workspace repository.
- Find logos and editorial images in [`public/images/`](../public/images/). Set `NEXT_PUBLIC_SITE_ORIGIN` to use the current environment's origin for absolute URLs in metadata and share links.
- For order lookup and Share Link, configure `STORE_BFF_SHARED_SECRET` and `STORE_CLIENT_IP_HEADER` together. Use a secret of at least 32 characters that matches Core, and choose a header your trusted proxy always overwrites with a single client IP address. If both settings are empty, Core rate limits by the frontend's IP. An incomplete configuration or invalid IP returns 503. See the [Store proxy configuration](../src/store/store-proxy-identity.ts).

Run `npm run dev` and open `http://localhost:3000`. Deployed environments use HTTPS so Secure session cookies work. Keep `PUBLIC_SITE_ORIGIN` and the OAuth callback aligned with the actual origin.

## Checks

Follow the [focused checks](../AGENTS.md#before-commit-and-push) before committing or pushing. Run `npm run check:commit` before pushing. It checks formatting and lint in an archive of HEAD using installed dependencies. Uncommitted edits cannot hide errors in the commit.

Prettier covers new files and existing formatted files. The [ignore list](../.prettierignore) records individual legacy files because some tests match literal source text. Keep lint and tests enabled for those files. Remove entries as you migrate their tests and format the corresponding files. Do not add new exceptions for formatting failures.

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

Use `npm run lint` to see all existing errors. CI runs [lint against a baseline](../scripts/lint-ci.mjs). When you fix an existing lint issue, remove its entry from the baseline. The [workflow](../.github/workflows/deploy-test.yml) also lists packaging, FTPS, worker, and smoke tests.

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
