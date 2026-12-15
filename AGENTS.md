# Public website instructions

When checked out inside the Natural Farming Vietnam workspace, also follow `../AGENTS.md` and its task-specific rules.

- Use npm and `package-lock.json`. Use Node 22.13 or later within Node 22 for local development and tests. See `package.json` for the supported toolchain versions.
- Keep Core API reads in the existing App Router loaders and BFF routes. Read site settings and Workshops from the public API. Keep auth and secrets on the server and interaction state in the UI. Treat Core's prices, quotas, and availability as authoritative.
- Compose from `src/components/` and the existing website styles. Reuse `src/lib/date-format.ts`, `src/lib/phone-number.ts`, and `PhoneInput` for matching use cases. Leave browser-based UI verification to the user unless they explicitly request it.
- Use `node --test` with the affected test files. Follow the existing checkout intent and idempotency behavior when changing order creation or recovery.
- Pushing to `dev` starts the [GitHub Actions test deployment](.github/workflows/deploy-test.yml).

[Source and behavior guide](docs/public-frontend.md) · [Development and deployment](docs/development.md)
