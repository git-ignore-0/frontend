import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const ts = require("typescript");

function load(path, requireStub, globals = {}) {
  assert.equal(existsSync(join(root, path)), true, `${path} must exist`);
  const code = ts.transpileModule(readFileSync(join(root, path), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: requireStub,
    URL,
    Headers,
    Request,
    Response,
    AbortSignal,
    DOMException,
    ...globals,
  });
  return exports;
}

test("account BFF only allows the account endpoints used by v1", () => {
  const { accountUpstreamTarget } = load("src/account/bff-path.ts", () => ({}));
  const target = (path, method) => JSON.parse(JSON.stringify(accountUpstreamTarget(path, method)));
  assert.deepEqual(target(["rewards"], "GET"), {
    path: "/api/v1/public/rewards",
    session: "none",
    query: "localized-page",
  });
  assert.deepEqual(target(["account"], "GET"), {
    path: "/api/v1/referrals/account",
    session: "required",
    query: "none",
  });
  assert.deepEqual(target(["points"], "GET"), {
    path: "/api/v1/referrals/points",
    session: "required",
    query: "page",
  });
  assert.deepEqual(target(["redemptions"], "GET"), {
    path: "/api/v1/referrals/redemptions",
    session: "required",
    query: "localized-page",
  });
  assert.deepEqual(target(["redemptions"], "POST"), {
    path: "/api/v1/referrals/redemptions",
    session: "required",
    query: "none",
  });
  assert.deepEqual(target(["invited-users"], "GET"), {
    path: "/api/v1/referrals/invited-users",
    session: "required",
    query: "page",
  });
  assert.deepEqual(target(["submit-code"], "POST"), {
    path: "/api/v1/referrals/submit-code",
    session: "required",
    query: "none",
  });
  assert.deepEqual(target(["csa-overview"], "GET"), {path:"/api/v1/memberships/overview",session:"required",query:"localized"});
  assert.deepEqual(target(["csa-quota"], "GET"), {path:"/api/v1/memberships/quota",session:"required",query:"localized"});
  assert.deepEqual(target(["csa-usage"], "GET"), {path:"/api/v1/memberships/usage",session:"required",query:"localized-page"});
  assert.deepEqual(target(["csa-voucher-preview"], "POST"), {path:"/api/v1/csa-voucher-preview",session:"required",query:"none"});
  assert.equal(target(["csa-voucher-preview"], "GET"), null);
  assert.deepEqual(target(["csa-payment-quotes"], "POST"), {path:"/api/v1/public/csa-payment-quotes",session:"required",query:"none"});
  assert.deepEqual(target(["csa-confirm-transfer"], "POST"), {path:"/api/v1/public/csa-purchase-requests/confirm-transfer",session:"required",query:"none"});
  assert.equal(target(["csa-purchase-status"], "POST"), null);
  assert.deepEqual(target(["csa-contract-tracker","lookup"], "POST"), {path:"/api/v1/public/csa-contract-tracker/lookup",session:"none",query:"none",trackerCookie:true});
  const id="11111111-1111-4111-8111-111111111111";
  assert.deepEqual(target(["memberships",id,"contract"], "GET"), {path:`/api/v1/memberships/${id}/contract`,session:"required",query:"none"});
  assert.deepEqual(target(["memberships",id,"contract","pdf"], "GET"), {path:`/api/v1/memberships/${id}/contract/pdf`,session:"required",query:"localized"});
  assert.equal(accountUpstreamTarget(["memberships","../admin","contract"], "GET"), null);
  assert.equal(accountUpstreamTarget(["submit-code"], "GET"), null);
  assert.equal(accountUpstreamTarget(["admin", "redemptions"], "GET"), null);
  assert.equal(accountUpstreamTarget(["redemptions", "uuid"], "GET"), null);
  assert.equal(accountUpstreamTarget(["rewards"], "POST"), null);
});

function routeHarness({ session = null } = {}) {
  const calls = [];
  let cleared = 0;
  const route = load("app/api/account/[...path]/route.ts", (id) => {
    if (id === "next/server") return {
      NextResponse: class NextResponse extends Response {
        static json(body, init) {
          return new Response(JSON.stringify(body), {
            ...init,
            headers: { "Content-Type": "application/json", ...init?.headers },
          });
        }
      },
    };
    if (id === "@/account/bff-path") {
      const paths = load("src/account/bff-path.ts", () => ({}));
      return paths;
    }
    if (id === "@/auth/server/config") return {
      authOrigin: () => "http://127.0.0.1:8000",
      publicSiteOrigin: () => "http://localhost:3000",
    };
    if (id === "@/auth/server/oauth") return {
      AuthServiceUnavailableError: class AuthServiceUnavailableError extends Error {},
      currentPublicSession: async (value) => value,
      sessionTokensChanged: () => false,
    };
    if (id === "@/auth/public-session-context") return load("src/auth/public-session-context.ts", () => ({}));
    if (id === "@/auth/server/session") return {
      publicSessionBinding: value => value ? "member" : "guest",
      clearSession: async () => { cleared += 1; },
      readSession: async () => session,
      writeSession: async () => {},
    };
    throw new Error(`Unexpected import ${id}`);
  }, {
    fetch: async (target, init) => {
      calls.push({ target: String(target), init });
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });
  return { route, calls, cleared: () => cleared };
}

test("account BFF rejects unauthenticated private reads and cross-origin mutations", async () => {
  const guest = routeHarness();
  const privateRead = new Request("http://localhost:3000/api/account/redemptions?page=1",{headers:{"X-NFV-Public-Session":"guest"}});
  const unauthorized = await guest.route.GET(privateRead, {
    params: Promise.resolve({ path: ["redemptions"] }),
  });
  assert.equal(unauthorized.status, 401);
  assert.equal(guest.calls.length, 0);

  const signedIn = routeHarness({
    session: { accessToken: "access", refreshToken: "refresh", expiresAt: Date.now() + 60_000 },
  });
  const attack = new Request("http://localhost:3000/api/account/redemptions", {
    method: "POST",
    headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
    body: JSON.stringify({ reward_id: "a", idempotency_key: "b" }),
  });
  const forbidden = await signedIn.route.POST(attack, {
    params: Promise.resolve({ path: ["redemptions"] }),
  });
  assert.equal(forbidden.status, 403);
  assert.equal(signedIn.calls.length, 0);
});

test("account BFF forwards the bearer token but never exposes it to the browser response", async () => {
  const harness = routeHarness({
    session: { accessToken: "secret-access", refreshToken: "refresh", expiresAt: Date.now() + 60_000 },
  });
  const request = new Request("http://localhost:3000/api/account/redemptions?locale=en&page=2",{headers:{"X-NFV-Public-Session":"member"}});
  const response = await harness.route.GET(request, {
    params: Promise.resolve({ path: ["redemptions"] }),
  });
  assert.equal(response.status, 200);
  assert.equal(harness.calls.length, 1);
  assert.equal(harness.calls[0].target, "http://127.0.0.1:8000/api/v1/referrals/redemptions?locale=en&page=2",{headers:{"X-NFV-Public-Session":"member"}});
  assert.equal(harness.calls[0].init.headers.Authorization, "Bearer secret-access");
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal((await response.text()).includes("secret-access"), false);
});

test("legacy CSA recovery is an authenticated, uncached GET by request code", async () => {
  const request = binding => new Request("http://localhost:3000/api/account/csa-purchase-requests/CSA-001",{headers:{"X-NFV-Public-Session":binding}});
  const params = (code) => ({ params: Promise.resolve({ path: ["csa-purchase-requests", code] }) });
  const guest = routeHarness();
  assert.equal((await guest.route.GET(request("guest"), params("CSA-001"))).status, 401);
  assert.equal(guest.calls.length, 0);

  const signedIn = routeHarness({ session: { accessToken: "member-access" } });
  assert.equal((await signedIn.route.GET(request("member"), params("../admin"))).status, 404);
  assert.equal(signedIn.calls.length, 0);
  const response = await signedIn.route.GET(request("member"), params("CSA-001"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal(signedIn.calls.length, 1);
  assert.equal(signedIn.calls[0].target, "http://127.0.0.1:8000/api/v1/csa-purchase-requests/CSA-001");
  assert.equal(signedIn.calls[0].init.method, "GET");
  assert.equal(signedIn.calls[0].init.headers.Authorization, "Bearer member-access");
  assert.equal(signedIn.calls[0].init.body, undefined);
});


test("CSA financial mutations reject anonymous sessions before forwarding upstream",async()=>{
  for(const path of ["csa-payment-quotes","csa-confirm-transfer"]){
    const guest=routeHarness();
    const request=new Request(`http://localhost:3000/api/account/${path}`,{method:"POST",headers:{Origin:"http://localhost:3000","Content-Type":"application/json","X-NFV-Public-Request":"1","X-NFV-Public-Session":"guest"},body:JSON.stringify({quote_token:"token"})});
    const response=await guest.route.POST(request,{params:Promise.resolve({path:[path]})});
    assert.equal(response.status,401);
    assert.equal(response.headers.get("Cache-Control"),"private, no-store");
    assert.equal(guest.calls.length,0);
  }
});
