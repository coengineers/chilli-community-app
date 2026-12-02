import { it, expect, vi, afterEach } from "vitest";
import {
  exampleLegacyKey,
  examplePublishableKey,
} from "../fixtures/supabase-key";
import app from "../../apps/api/src/index";
import { readFileSync } from "node:fs";
const env = {
  APP_ENV: "local",
  APP_ORIGIN: "http://127.0.0.1:21925",
  SUPABASE_URL: "http://127.0.0.1:21921",
  SUPABASE_PUBLISHABLE_KEY: examplePublishableKey,
};
afterEach(() => vi.unstubAllGlobals());
it("returns liveness without contacting a provider, with no-store and request ID", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await app.request("http://127.0.0.1/api/health", {}, env);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("x-request-id")).toMatch(/^[\da-f-]{36}$/);
  expect(fetch).not.toHaveBeenCalled();
});
it("names the release it belongs to, even before the app has its database", async () => {
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  expect(version).not.toBe("0.1.0");
  const response = await app.request("http://127.0.0.1/api/health", {}, {});
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok", version });
});
it("readiness fails safely when the dependency is unavailable", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("private-provider-detail")),
  );
  const response = await app.request("http://127.0.0.1/api/ready", {}, env);
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private-provider-detail");
});
it("local configuration refuses public hostnames", async () => {
  const response = await app.request(
    "https://accidental.example.test/api/config",
    {},
    env,
  );
  expect(response.status).toBe(503);
});
it("rejects an unapproved browser origin before authentication or provider I/O", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await app.request(
    "http://127.0.0.1/api/files",
    { headers: { Origin: "https://attacker.example" } },
    env,
  );
  expect(response.status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});
it("missing config fails closed without disclosing environment values", async () => {
  const response = await app.request("http://127.0.0.1/api/config", {}, {});
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("SUPABASE");
});
it("with no database or settings yet, the app says it is not open, not that it cannot connect", async () => {
  for (const path of [
    "/api/config",
    "/api/files",
    "/api/gumroad/" + "c".repeat(64),
  ]) {
    const response = await app.request(
      "http://127.0.0.1" + path,
      { method: path.includes("gumroad") ? "POST" : "GET" },
      {
        APP_ENV: "production",
        APP_ORIGIN: "https://app.chilli.example.test",
      },
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      state: "not-open-yet",
      error: "Chilli is not open yet.",
    });
  }
});
it("public configuration exposes only the deliberately public allowlist", async () => {
  const response = await app.request(
    "http://127.0.0.1/api/config",
    {},
    { ...env, PRIVATE_SERVER_VALUE: "do-not-expose" },
  );
  expect(await response.json()).toEqual({
    url: env.SUPABASE_URL,
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY,
    local: true,
    joining: "closed",
    livePayments: false,
    demo: false,
  });
});
it("requires a bearer token on private endpoints", async () => {
  const response = await app.request("http://127.0.0.1/api/files", {}, env);
  expect(response.status).toBe(401);
});
// Gumroad's sale notification (Epic 3): the answers Gumroad acts on.
const privatePart = "c".repeat(64);
function gumroadPost(path = privatePart) {
  return app.request(
    "http://127.0.0.1/api/gumroad/" + path,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        sale_id: "practice-sale",
        product_id: "practice-product",
        email: "practice@example.test",
        resource_name: "sale",
      }).toString(),
    },
    env,
  );
}
it("asks Gumroad to try again when the store cannot keep a notification, without its details", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("private-provider-detail")),
  );
  const response = await gumroadPost();
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private-provider-detail");
});
it("answers a genuine notification with 200 and a refused one with 404, which Gumroad does not retry", async () => {
  const answer = (outcome: string) =>
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(outcome), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
  vi.stubGlobal("fetch", answer("accepted"));
  expect((await gumroadPost()).status).toBe(200);
  vi.stubGlobal("fetch", answer("duplicate"));
  expect((await gumroadPost()).status).toBe(200);
  vi.stubGlobal("fetch", answer("refused"));
  expect((await gumroadPost()).status).toBe(404);
});
it("refuses a notification to a wrong-looking address without asking the store", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect((await gumroadPost("not-the-private-part")).status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});
const demoEnv = {
  ...env,
  DEMO_EMAIL: "demo@example.test",
  DEMO_PASSWORD: "REPLACE_WITH_TEST_PASSWORD",
};
it("tells the browser the shared demo login, and tells search engines to keep out", async () => {
  const response = await app.request(
    "http://127.0.0.1/api/config",
    {},
    demoEnv,
  );
  const result = (await response.json()) as { demo: boolean };
  expect(result.demo).toBe(true);
  expect(JSON.stringify(result)).not.toContain(demoEnv.DEMO_PASSWORD);
  expect(JSON.stringify(result)).not.toContain(demoEnv.DEMO_EMAIL);
  expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  const plain = await app.request("http://127.0.0.1/api/config", {}, env);
  expect(((await plain.json()) as { demo: unknown }).demo).toBe(false);
});
it("refuses every change from the demo member before anything is written", async () => {
  const fetch = vi.fn(async () =>
    Response.json({
      id: "11111111-1111-4111-8111-111111111111",
      email: "Demo@example.test",
    }),
  );
  vi.stubGlobal("fetch", fetch);
  const response = await app.request(
    "http://127.0.0.1/api/trpc/saveProfile",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer replace-with-mocked-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ displayName: "Changed" }),
    },
    demoEnv,
  );
  expect(response.status).toBe(403);
  expect(response.headers.get("x-demo-refused")).toBe("1");
  expect(await response.json()).toMatchObject({
    error: "Demo: nothing you do here is saved.",
  });
  // Only the sign-in check was made: no write reached the database.
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("rejects privileged keys before readiness or public configuration can use them", async () => {
  const provider = vi.fn();
  vi.stubGlobal("fetch", provider);
  const privilegedKeys = [
    exampleLegacyKey("service_role"),
    "sb_" + "secret_" + "x".repeat(24),
  ];
  for (const key of privilegedKeys) {
    for (const endpoint of ["config", "ready"]) {
      const response = await app.request(
        "http://127.0.0.1/api/" + endpoint,
        {},
        { ...env, SUPABASE_PUBLISHABLE_KEY: key },
      );
      expect(response.status).toBe(503);
      const body = await response.text();
      expect(body.includes(key)).toBe(false);
      expect(body.includes("publishableKey")).toBe(false);
    }
  }
  expect(provider).not.toHaveBeenCalled();
});

it("blocks hosted configuration and data routes when the payment mode differs", async () => {
  const hosted = {
    ...env,
    APP_ENV: "production",
    APP_ORIGIN: "https://app.example.test",
    SUPABASE_URL: "https://database.example.test",
  };
  const provider = vi.fn(async () => Response.json(false));
  vi.stubGlobal("fetch", provider);
  for (const path of [
    "/api/config",
    "/api/ready",
    "/api/week-media/practice-week.mp4",
  ]) {
    const refused = await app.request(hosted.APP_ORIGIN + path, {}, hosted);
    expect(refused.status).toBe(503);
    expect(await refused.json()).toMatchObject({ state: "not-open-yet" });
  }
  expect(provider.mock.calls).toHaveLength(3);
  provider.mockImplementation(async () => Response.json(true));
  const allowed = await app.request(
    hosted.APP_ORIGIN + "/api/config",
    {},
    hosted,
  );
  expect(allowed.status).toBe(200);
  expect(await allowed.json()).toMatchObject({ livePayments: true });
});
