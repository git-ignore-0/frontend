import assert from "node:assert/strict";
import crypto from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const ts = require("typescript");
const source = (path) => readFileSync(join(root, path), "utf8");

function load(path, requireStub, globals = {}) {
  assert.equal(existsSync(join(root, path)), true, `${path} must exist`);
  const code = ts.transpileModule(source(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: (id) => {
      if (id === "@/account/referral-presentation") return load("src/account/referral-presentation.ts");
      if (id === "../lib/phone-number.ts") return load("src/lib/phone-number.ts");
      if (id === "../public-session-context") return load("src/auth/public-session-context.ts");
      return requireStub(id);
    },
    URL,
    URLSearchParams,
    Headers,
    Request,
    Response,
    AbortSignal,
    Buffer,
    process,
    crypto,
    ...globals,
  });
  return exports;
}

const verifiedEmailOnly = {
  sub: "3f7d06cb-8d37-44d5-a5ab-1e284f9d37d9",
  name: "NFV Member",
  email: "member@example.com",
  email_verified: true,
  login_phone_number: null,
  locale: "vi",
  status: "active",
  roles: ["member"],
  phone_number: "",
  date_of_birth: "1990-06-15",
};
const phoneOnly = {
  ...verifiedEmailOnly,
  email: null,
  email_verified: false,
  login_phone_number: "+84912345678",
  phone_number: "+84 912 345 678",
};
const unverifiedEmail = { ...phoneOnly, email: "unverified@example.com" };
const parseValidation = () => load("src/auth/server/validation.ts", (id) => {
  if (id === "../core-user.ts") return load("src/auth/core-user.ts", () => ({}));
  throw new Error(`Unexpected import ${id}`);
});

test("auth boundary validates Core payloads and rejects unsafe return targets", () => {
  const validation = parseValidation();
  for (const user of [phoneOnly, unverifiedEmail, verifiedEmailOnly]) {
    assert.deepEqual(JSON.parse(JSON.stringify(validation.parseMeResponse({ data: user }))), user);
  }
  for (const invalid of [
    { status: "suspended" },
    { email: null },
    { email: 1 },
    { email_verified: "true" },
    { login_phone_number: 84912345678 },
    { login_phone_number: undefined },
    { phone_number: 84912345678 },
    { date_of_birth: "1990-02-31" },
  ]) {
    assert.throws(
      () => validation.parseMeResponse({ data: { ...verifiedEmailOnly, ...invalid } }),
      /invalid_me_response/,
    );
  }
  assert.deepEqual(
    JSON.parse(JSON.stringify(validation.parseMeResponse({
      data: { ...verifiedEmailOnly, date_of_birth: null },
    }))),
    { ...verifiedEmailOnly, date_of_birth: null },
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(validation.parseTokenResponse({
      access_token: "access",
      refresh_token: "refresh",
      expires_in: 3600,
      token_type: "Bearer",
      scope: "profile email",
    }))),
    { access_token: "access", refresh_token: "refresh", expires_in: 3600, token_type: "Bearer", scope: "profile email" },
  );
  assert.throws(() => validation.parseTokenResponse({ access_token: "", expires_in: 0, token_type: "Bearer" }));
  assert.equal(validation.safeReturnTo("/account/vi?tab=profile", "/vi", "http://localhost:3000"), "/account/vi?tab=profile");
  for (const unsafe of ["https://evil.example", "//evil.example", "\\evil.example", "javascript:alert(1)"])
    assert.equal(validation.safeReturnTo(unsafe, "/vi", "http://localhost:3000"), "/vi", unsafe);
});

function authRoundTrip(coreUser) {
  const cookieValues = new Map();
  const store = {
    get: (name) => cookieValues.has(name) ? { value: cookieValues.get(name) } : undefined,
    getAll: () => [...cookieValues].map(([name, value]) => ({ name, value })),
    set: (name, value) => cookieValues.set(name, value),
    delete: (name) => cookieValues.delete(name),
  };
  const config = {
    authOrigin: () => "https://auth.example.test",
    publicSiteOrigin: () => "https://site.example.test",
    oauthClientId: () => "public-client",
    oauthClientSecret: () => "test-client-secret",
    sessionSecret: () => "s".repeat(32),
  };
  const session = load("src/auth/server/session.ts", (id) => {
    if (id === "server-only") return {};
    if (id === "node:crypto") return { __esModule: true, default: crypto };
    if (id === "next/headers") return { cookies: async () => store };
    if (id === "@/auth/server/config") return config;
    throw new Error(`Unexpected import ${id}`);
  });
  let now = Date.now();
  let profileStatus = 200;
  const authorizations = [];
  const tokenRequests = [];
  const oauth = load("src/auth/server/oauth.ts", (id) => {
    if (id === "server-only") return {};
    if (id === "node:crypto") return { __esModule: true, default: crypto };
    if (id === "@/auth/server/config") return config;
    if (id === "@/auth/server/validation") return parseValidation();
    throw new Error(`Unexpected import ${id}`);
  }, {
    Date: { now: () => now },
    fetch: async (url, init) => {
      if (url === "https://auth.example.test/oauth/token") {
        tokenRequests.push(init.body);
        const rotated = init.body.get("grant_type") === "refresh_token";
        return Response.json({
          access_token: rotated ? "rotated-access" : "initial-access",
          refresh_token: rotated ? "rotated-refresh" : "initial-refresh",
          expires_in: 3600,
          token_type: "Bearer",
        });
      }
      assert.equal(url, "https://auth.example.test/api/v1/me");
      authorizations.push(init.headers.Authorization);
      return Response.json({ data: coreUser }, { status: profileStatus });
    },
  });
  const nextServer = { NextResponse: {
    redirect: (url) => new Response(null, { status: 307, headers: { Location: url } }),
    json: Response.json,
  } };
  const routeImports = (id) => {
    if (id === "next/server") return nextServer;
    if (id === "@/auth/server/config") return config;
    if (id === "@/auth/server/oauth") return oauth;
    if (id === "@/auth/server/session") return session;
    if (id === "@/auth/server/validation") return parseValidation();
    throw new Error(`Unexpected import ${id}`);
  };
  const callback = load("app/api/auth/callback/route.ts", routeImports);
  const sessionRoute = load("app/api/auth/session/route.ts", routeImports);
  const accountRoute = load("app/api/auth/account/route.ts", routeImports);
  return {
    callback, sessionRoute, accountRoute, session, authorizations, tokenRequests,
    expireAccessToken: () => { now += 3600_001; },
    revokeAccountAccess: () => { profileStatus = 403; },
  };
}

for (const [label, coreUser] of [
  ["a phone-only account", phoneOnly],
  ["an unverified email account", unverifiedEmail],
  ["a verified legacy email-only account", verifiedEmailOnly],
]) {
  test(`OAuth callback and session refresh keep ${label} authenticated`, async () => {
    const h = authRoundTrip(coreUser);
    const returnTo = "/account/vi?tab=profile";
    await h.session.writeOAuthFlow({ state: "expected", verifier: "test-verifier", returnTo, locale: "vi" });
    const callback = await h.callback.GET({
      nextUrl: new URL("https://site.example.test/api/auth/callback?code=code&state=expected"),
    });
    assert.equal(callback.headers.get("Location"), `https://site.example.test${returnTo}`);
    assert.equal(h.tokenRequests[0].get("code_verifier"), "test-verifier");
    assert.equal(h.tokenRequests[0].get("redirect_uri"), "https://site.example.test/api/auth/callback");
    assert.deepEqual((await (await h.sessionRoute.GET()).json()).data.user, coreUser);

    h.expireAccessToken();
    assert.deepEqual((await (await h.sessionRoute.GET()).json()).data.user, coreUser);
    assert.equal(h.tokenRequests[1].get("grant_type"), "refresh_token");
    assert.equal(h.tokenRequests[1].get("scope"), "profile email");
    assert.equal((await h.session.readSession()).accessToken, "rotated-access");
    assert.deepEqual(h.authorizations, ["Bearer initial-access", "Bearer initial-access", "Bearer rotated-access"]);
  });
}

test("the session route reads a legacy cookie, verifies /me, and expires it if locked", async () => {
  const h = authRoundTrip(verifiedEmailOnly);
  const legacyUser = { ...verifiedEmailOnly };
  delete legacyUser.login_phone_number;
  await h.session.writeSession({
    accessToken: "legacy-access",
    refreshToken: "legacy-refresh",
    expiresAt: Date.now() + 3600_000,
    user: legacyUser,
  });
  const current = await h.sessionRoute.GET();
  assert.deepEqual((await current.json()).data.user, verifiedEmailOnly);
  assert.deepEqual(h.authorizations, ["Bearer legacy-access"]);

  h.revokeAccountAccess();
  const expired = await h.sessionRoute.GET();
  assert.equal(expired.status, 401);
  assert.deepEqual(await expired.json(), { error: "session_expired" });
  assert.equal(await h.session.readSession(), null);
});

test("account edit redirects to Core with the matching locale and profile tab in return_to", () => {
  const h = authRoundTrip(verifiedEmailOnly);
  for (const locale of ["vi", "en"]) {
    const requestUrl = new URL("https://site.example.test/api/auth/account");
    requestUrl.searchParams.set("returnTo", `/account/${locale}?tab=profile`);
    const target = new URL(h.accountRoute.GET({ nextUrl: requestUrl }).headers.get("Location"));
    assert.equal(target.origin, "https://auth.example.test");
    assert.equal(target.pathname, "/account");
    assert.equal(target.searchParams.get("return_to"), `https://site.example.test/account/${locale}?tab=profile`);
  }
});

test("sealed auth cookies are confidential, tamper-evident and HttpOnly", async () => {
  const values = new Map();
  const writes = [];
  const store = {
    get: (name) => values.has(name) ? { value: values.get(name) } : undefined,
    set: (name, value, options) => { values.set(name, value); writes.push({ name, value, options }); },
    delete: (name) => values.delete(name),
  };
  const session = load("src/auth/server/session.ts", (id) => {
    if (id === "server-only") return {};
    if (id === "node:crypto") return { __esModule: true, default: crypto };
    if (id === "next/headers") return { cookies: async () => store };
    if (id === "@/auth/server/config") return { sessionSecret: () => "s".repeat(32) };
    throw new Error(`Unexpected import ${id}`);
  });
  const payload = { accessToken: "secret-access", refreshToken: "secret-refresh", expiresAt: 123, user: { sub: "uuid" } };
  await session.writeSession(payload);
  assert.equal(writes[0].name, "nfv_public_session");
  assert.equal(writes[0].options.httpOnly, true);
  assert.equal(writes[0].options.sameSite, "lax");
  assert.equal(writes[0].value.includes("secret-access"), false);
  const initial=await session.readSession();
  assert.deepEqual(JSON.parse(JSON.stringify(initial)), {...payload,legacyBinding:session.publicSessionBinding(initial)});
  assert.match(initial.legacyBinding,/^[a-zA-Z0-9_-]{43}$/);
  const sealed = writes[0].value;
  values.set("nfv_public_session", `${sealed.slice(0, -1)}${sealed.endsWith("a") ? "b" : "a"}`);
  assert.equal(await session.readSession(), null);
});

async function startOAuth(path, invite) {
  let flow;
  let randomCalls = 0;
  const begin = load("src/auth/server/begin.ts", (id) => {
    if (id === "server-only") return {};
    if (id === "next/server") return { NextResponse: { redirect: (url) => ({ location: String(url) }) } };
    if (id === "@/auth/server/config") return {
      authOrigin: () => "http://127.0.0.1:8000",
      oauthClientId: () => "public-client",
      publicSiteOrigin: () => "http://localhost:3000",
    };
    if (id === "@/auth/server/oauth") return {
      PUBLIC_SCOPES: "profile email",
      pkceChallenge: (value) => `challenge:${value}`,
      randomUrlSafe: () => randomCalls++ === 0 ? "state" : "verifier",
    };
    if (id === "@/auth/server/session") return { writeOAuthFlow: async (value) => { flow = value; } };
    if (id === "@/auth/server/validation") return {
      parseLocale: (value) => value === "en" ? "en" : "vi",
      safeReturnTo: (value, fallback) => value?.startsWith("/") && !value.startsWith("//") ? value : fallback,
    };
    throw new Error(`Unexpected import ${id}`);
  });
  const nextUrl = new URL(path, "http://localhost:3000");
  const route = load("app"+nextUrl.pathname+"/route.ts", id => {
    assert.equal(id, "@/auth/server/begin");
    return begin;
  });
  const cookies = new Map(invite ? [["nfv_referral", {value:invite}]] : []);
  const response = await route.GET({nextUrl, cookies});
  return {target:new URL(response.location),flow:JSON.parse(JSON.stringify(flow))};
}

test("OAuth begin creates PKCE state and only redirects to the configured Core origin", async () => {
  const {target,flow} = await startOAuth("/api/auth/register?locale=en&returnTo=%2Faccount%2Fen");
  assert.equal(target.origin, "http://127.0.0.1:8000");
  assert.equal(target.pathname, "/oauth/authorize");
  assert.equal(target.searchParams.get("redirect_uri"), "http://localhost:3000/api/auth/callback");
  assert.equal(target.searchParams.get("scope"), "profile email");
  assert.equal(target.searchParams.get("screen_hint"), "signup");
  assert.deepEqual(flow, { state: "state", verifier: "verifier", returnTo: "/account/en", locale: "en" });
});

test("sign-in tracks the previous invitation for cleanup without sending it to Core", async () => {
  const {target,flow} = await startOAuth("/api/auth/login?locale=vi","NFV2345678");
  assert.equal(flow.referralCode,"NFV2345678");
  assert.equal(target.searchParams.has("referral_code"),false);
  assert.equal(target.searchParams.has("screen_hint"),false);
});

test("malformed cookies are ignored at registration", async () => {
  const {target,flow} = await startOAuth("/api/auth/register?locale=en","bad");
  assert.equal(flow.referralCode,undefined);
  assert.equal(target.searchParams.has("referral_code"),false);
});

test("referred signup keeps the code in the encrypted OAuth flow and authorize request", async () => {
  const {target,flow} = await startOAuth("/api/auth/register?locale=vi&returnTo=/checkout/vi","NFV2345678");
  assert.equal(target.searchParams.get("referral_code"), "NFV2345678");
  assert.deepEqual(flow, {
    state: "state", verifier: "verifier", returnTo: "/checkout/vi", locale: "vi", referralCode: "NFV2345678",
  });
});

test("invites open home and retain a private signup code independently of the banner", async () => {
  let session = null;
  const route = load("app/ref/[code]/route.ts", (id) => {
    if (id === "next/server") return require(id);
    if (id === "@/auth/server/config") return { publicSiteOrigin: () => "https://site.test" };
    if (id === "@/auth/server/session") return { readSession: async () => session };
    if (id === "@/auth/server/validation") return parseValidation();
    throw new Error(`Unexpected import ${id}`);
  });
  const capture=(code,locale="vi")=>route.GET({nextUrl:new URL("https://site.test/ref/"+code+"?locale="+locale)}, {params:Promise.resolve({code})});
  const anonymous=await capture("nfv2345678");
  assert.equal(anonymous.headers.get("location"),"https://site.test/vi");
  assert.match(anonymous.headers.get("cache-control"),/no-store/);
  const cookie=anonymous.cookies.get("nfv_referral");
  assert.equal(cookie.value,"NFV2345678");
  assert.equal(cookie.maxAge,2592000);
  assert.equal(cookie.httpOnly,true);
  assert.equal(cookie.secure,true);
  assert.equal(anonymous.cookies.get("nfv_invite_banner").value,"guest");
  session={accessToken:"token"};
  const member=await capture("nfv2345678","en");
  assert.equal(member.headers.get("location"),"https://site.test/en");
  assert.equal(member.cookies.has("nfv_referral"),false);
  assert.equal(member.cookies.get("nfv_invite_banner").value,"NFV2345678");
  const invalid=await capture("bad");
  assert.equal(invalid.cookies.getAll().length,0);
});

test("refresh verifies the rotated access token through Core /me before authenticating", async () => {
  const calls = [];
  const refreshedUser = {
    sub: "3f7d06cb-8d37-44d5-a5ab-1e284f9d37d9",
    name: "Fresh Profile",
    email: "fresh@example.com",
    email_verified: true,
    locale: "en",
    status: "active",
    roles: ["member"],
  };
  const oauth = load("src/auth/server/oauth.ts", (id) => {
    if (id === "server-only") return {};
    if (id === "node:crypto") return { __esModule: true, default: crypto };
    if (id === "@/auth/server/config") return {
      authOrigin: () => "http://127.0.0.1:8000",
      oauthClientId: () => "public-client",
      oauthClientSecret: () => "client-secret",
      publicSiteOrigin: () => "http://localhost:3000",
    };
    if (id === "@/auth/server/validation") return {
      parseTokenResponse: (value) => value,
      parseMeResponse: (value) => value.data,
    };
    throw new Error(`Unexpected import ${id}`);
  }, {
    fetch: async (input) => {
      const url = new URL(input);
      calls.push(url.pathname);
      if (url.pathname === "/oauth/token") {
        return new Response(JSON.stringify({
          access_token: "rotated-access",
          refresh_token: "rotated-refresh",
          expires_in: 3600,
          token_type: "Bearer",
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.pathname === "/api/v1/me") {
        return new Response(JSON.stringify({ data: refreshedUser }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      throw new Error(`Unexpected fetch ${url}`);
    },
  });
  const current = await oauth.currentPublicSession({
    sessionId: "6a44a12c-8888-4000-8000-123456789abc",
    accessToken: "expired-access",
    refreshToken: "old-refresh",
    expiresAt: Date.now() - 1,
    user: { ...refreshedUser, name: "Stale Profile" },
  });
  assert.deepEqual(calls, ["/oauth/token", "/api/v1/me"]);
  assert.equal(current.accessToken, "rotated-access");
  assert.equal(current.sessionId, "6a44a12c-8888-4000-8000-123456789abc");
  assert.equal(current.user.name, "Fresh Profile");
});

test("refresh exposes rotated credentials when Core /me is transiently unavailable", async () => {
  const oauth = load("src/auth/server/oauth.ts", (id) => {
    if (id === "server-only") return {};
    if (id === "node:crypto") return { __esModule: true, default: crypto };
    if (id === "@/auth/server/config") return {
      authOrigin: () => "http://127.0.0.1:8000",
      oauthClientId: () => "public-client",
      oauthClientSecret: () => "client-secret",
      publicSiteOrigin: () => "http://localhost:3000",
    };
    if (id === "@/auth/server/validation") return {
      parseTokenResponse: (value) => value,
      parseMeResponse: (value) => value.data,
    };
    throw new Error(`Unexpected import ${id}`);
  }, {
    fetch: async (input) => {
      const pathname = new URL(input).pathname;
      if (pathname === "/oauth/token") {
        return new Response(JSON.stringify({
          access_token: "rotated-access",
          refresh_token: "rotated-refresh",
          expires_in: 3600,
          token_type: "Bearer",
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response("unavailable", { status: 503 });
    },
  });
  const staleUser = { sub: "uuid", name: "Stale Profile" };

  await assert.rejects(
    oauth.currentPublicSession({
      sessionId: "6a44a12c-8888-4000-8000-123456789abc",
      accessToken: "expired-access",
      refreshToken: "old-refresh",
      expiresAt: Date.now() - 1,
      user: staleUser,
    }),
    (error) => {
      assert.ok(error instanceof oauth.AuthServiceUnavailableError);
      assert.equal(error.rotatedSession?.accessToken, "rotated-access");
      assert.equal(error.rotatedSession?.sessionId, "6a44a12c-8888-4000-8000-123456789abc");
      assert.equal(error.rotatedSession?.refreshToken, "rotated-refresh");
      assert.equal(error.rotatedSession?.user, staleUser);
      return true;
    },
  );
});

test("OAuth callback failure consumes only its flow and preserves an established session", async () => {
  let clearCalls = 0;
  let exchangeCalls = 0;
  const callback = load("app/api/auth/callback/route.ts", (id) => {
    if (id === "next/server") return {
      NextResponse: { redirect: (url) => ({ location: String(url) }) },
    };
    if (id === "@/auth/server/config") return { publicSiteOrigin: () => "http://localhost:3000" };
    if (id === "@/auth/server/oauth") return {
      exchangeCode: async () => { exchangeCalls += 1; throw new Error("exchange failed"); },
    };
    if (id === "@/auth/server/session") return {
      clearSession: async () => { clearCalls += 1; },
      consumeOAuthFlow: async () => ({ state: "expected", verifier: "verifier", returnTo: "/account/en", locale: "en" }),
      writeSession: async () => { throw new Error("must not write a failed exchange"); },
    };
    throw new Error(`Unexpected import ${id}`);
  });

  const mismatch = await callback.GET({ nextUrl: new URL("http://localhost:3000/api/auth/callback?code=code&state=wrong") });
  assert.equal(mismatch.location, "http://localhost:3000/en?auth=oauth");
  assert.equal(exchangeCalls, 0);
  assert.equal(clearCalls, 0);

  const failedExchange = await callback.GET({ nextUrl: new URL("http://localhost:3000/api/auth/callback?code=code&state=expected") });
  assert.equal(failedExchange.location, "http://localhost:3000/en?auth=oauth");
  assert.equal(exchangeCalls, 1);
  assert.equal(clearCalls, 0);
});

test("logout rejects cross-origin POSTs before clearing the session", async () => {
  let clearCalls = 0;
  const logout = load("app/api/auth/logout/route.ts", (id) => {
    if (id === "next/server") return {
      NextResponse: {
        json: (body, init) => ({ body, status: init?.status ?? 200 }),
        redirect: (url, status) => ({ location: String(url), status }),
      },
    };
    if (id === "@/auth/server/config") return {
      authOrigin: () => "http://127.0.0.1:8000",
      publicSiteOrigin: () => "http://localhost:3000",
    };
    if (id === "@/auth/server/session") return { readSession: async()=>({sessionId:"member"}), publicSessionBinding:session=>session.sessionId, clearSession: async () => { clearCalls += 1; } };
    if (id === "@/auth/server/validation") return { parseLocale: (value) => value === "en" ? "en" : "vi" };
    throw new Error(`Unexpected import ${id}`);
  });

  const rejected = await logout.POST({
    headers: new Headers({ origin: "https://evil.example" }),
    nextUrl: new URL("http://localhost:3000/api/auth/logout?locale=en"),
  });
  assert.equal(rejected.status, 403);
  assert.equal(clearCalls, 0);

  const stale = await logout.POST({
    headers: new Headers({ origin: "http://localhost:3000" }),
    formData: async()=>new URLSearchParams({sessionBinding:"previous-member"}),
    nextUrl: new URL("http://localhost:3000/api/auth/logout?locale=en"),
  });
  assert.equal(stale.status,409);
  assert.equal(clearCalls,0);
  const accepted = await logout.POST({
    formData: async()=>new URLSearchParams({sessionBinding:"member"}),
    headers: new Headers({ origin: "http://localhost:3000" }),
    nextUrl: new URL("http://localhost:3000/api/auth/logout?locale=en"),
  });
  assert.equal(accepted.status, 303);
  assert.equal(new URL(accepted.location).origin, "http://127.0.0.1:8000");
  assert.equal(clearCalls, 1);
});

test("session endpoint persists rotated tokens before returning the verified user", async () => {
  const original = { accessToken: "old", refreshToken: "old-refresh", expiresAt: 1, user: { sub: "uuid", name: "Old" } };
  const current = { accessToken: "new", refreshToken: "new-refresh", expiresAt: 2, user: { sub: "uuid", name: "Verified" } };
  let written = null;
  const sessionRoute = load("app/api/auth/session/route.ts", (id) => {
    if (id === "next/server") return {
      NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200, headers: init?.headers }) },
    };
    if (id === "@/auth/server/oauth") return {
      AuthServiceUnavailableError: class extends Error {},
      currentPublicSession: async () => current,
      sessionTokensChanged: () => true,
    };
    if (id === "@/auth/server/session") return {
      publicSessionBinding: ()=>"binding",
      clearSession: async () => { throw new Error("must not clear a valid session"); },
      readSession: async () => original,
      writeSession: async (value) => { written = value; },
    };
    throw new Error(`Unexpected import ${id}`);
  });

  const response = await sessionRoute.GET();
  assert.equal(response.status, 200);
  assert.equal(response.body.data.user.name, "Verified");
  assert.equal(response.body.data.binding,"binding");
  assert.equal(response.headers["Cache-Control"], "private, no-store");
  assert.deepEqual(JSON.parse(JSON.stringify(written)), current);
});

test("session endpoint retains rotated credentials but withholds stale user when /me is unavailable", async () => {
  const rotated = { accessToken: "new", refreshToken: "new-refresh", expiresAt: 2, user: { sub: "uuid", name: "Stale" } };
  class Unavailable extends Error {
    constructor() {
      super("offline");
      this.rotatedSession = rotated;
    }
  }
  let written = null;
  let clearCalls = 0;
  const sessionRoute = load("app/api/auth/session/route.ts", (id) => {
    if (id === "next/server") return {
      NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) },
    };
    if (id === "@/auth/server/oauth") return {
      AuthServiceUnavailableError: Unavailable,
      currentPublicSession: async () => { throw new Unavailable(); },
      sessionTokensChanged: () => false,
    };
    if (id === "@/auth/server/session") return {
      clearSession: async () => { clearCalls += 1; },
      readSession: async () => ({ accessToken: "old", refreshToken: "old-refresh", expiresAt: 1, user: rotated.user }),
      writeSession: async (value) => { written = value; },
    };
    throw new Error(`Unexpected import ${id}`);
  });

  const response = await sessionRoute.GET();
  assert.equal(response.status, 502);
  assert.deepEqual(JSON.parse(JSON.stringify(response.body)), { error: "upstream_unavailable" });
  assert.equal(response.body?.data?.user, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(written)), rotated);
  assert.equal(clearCalls, 0);
});

test("v1 auth UI always uses same-origin BFF and no session feature flag", () => {
  const siteAuth = source("src/auth/site-auth.ts");
  const provider = source("src/auth/AuthProvider.tsx");
  const logout = source("src/components/auth/LogoutButton.tsx");
  assert.doesNotMatch(siteAuth, /NEXT_PUBLIC_SITE_ORIGIN|NEXT_PUBLIC_V2_SITE_ORIGIN|externalSiteAccountHref/);
  assert.doesNotMatch(provider, /SESSION_ENABLED/);
  assert.doesNotMatch(logout, /externalSiteAccountHref|Manage sign-out|Quản lý đăng xuất/);
  assert.match(siteAuth, /return `\/api\/auth\/\$\{action\}\?\$\{query\}`/);
  assert.match(logout, /<form method="post" action=\{siteLogoutHref\(ui.locale\)\}>/);
});

test("all required auth BFF route handlers exist", () => {
  for (const route of ["login", "register", "callback", "session", "logout", "account"])
    assert.equal(existsSync(join(root, `app/api/auth/${route}/route.ts`)), true, route);
});

test("successful authentication clears only the invitation captured at the start",async()=>{
  const callback=load("app/api/auth/callback/route.ts",id=>{
    if(id==="next/server")return require(id);
    if(id==="@/auth/server/config")return {publicSiteOrigin:()=>"https://site.test"};
    if(id==="@/auth/server/oauth")return {exchangeCode:async()=>({})};
    if(id==="@/auth/server/session")return {
      consumeOAuthFlow:async()=>({state:"ok",returnTo:"/vi",referralCode:"NFV2345678"}),
      startSession:async()=>{},
    };
    throw new Error(id);
  });
  const finish=value=>callback.GET({
    nextUrl:new URL("https://site.test/api/auth/callback?code=abc&state=ok"),
    cookies:new Map([["nfv_referral",{value}]]),
  });
  const response=await finish("NFV2345678");
  assert.equal(response.headers.get("location"),"https://site.test/vi");
  for(const name of ["nfv_referral","nfv_invite_banner"]){
    assert.equal(response.cookies.get(name).expires.getTime(),0);
  }
  assert.equal((await finish("NFV2345679")).cookies.getAll().length,0);
});
