import { it, expect } from "vitest";
import {
  exampleLegacyKey,
  examplePublishableKey,
} from "../fixtures/supabase-key";
import { parseConfiguration } from "../../packages/config/src";
const base = {
  SUPABASE_URL: "http://127.0.0.1:21921",
  SUPABASE_PUBLISHABLE_KEY: examplePublishableKey,
  APP_ORIGIN: "http://127.0.0.1:21925",
  APP_ENV: "local",
};
it("accepts a complete local configuration and strips undeclared bindings", () => {
  expect(
    parseConfiguration({ ...base, PRIVATE_VALUE: "never-shared" }),
  ).toEqual({ ...base, JOINING: "closed" });
});
it.each(["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "APP_ORIGIN", "APP_ENV"])(
  "rejects a missing %s",
  (key) => {
    const value: Record<string, unknown> = { ...base };
    delete value[key];
    expect(() => parseConfiguration(value)).toThrow();
  },
);
it("accepts HTTPS hosted configuration and rejects insecure origins", () => {
  const hosted = {
    ...base,
    APP_ENV: "production",
    APP_ORIGIN: "https://business.example",
    SUPABASE_URL: "https://project.example.test",
  };
  expect(parseConfiguration({ ...hosted, JOINING: "open" })).toEqual({
    ...hosted,
    JOINING: "open",
  });
  expect(() =>
    parseConfiguration({ ...hosted, APP_ORIGIN: "http://business.example" }),
  ).toThrow();
});
it("accepts the public demo's shared login, and only as a pair", () => {
  const demo = {
    ...base,
    DEMO_EMAIL: "demo@example.test",
    DEMO_PASSWORD: "REPLACE_WITH_TEST_PASSWORD",
  };
  expect(parseConfiguration(demo)).toEqual({ ...demo, JOINING: "closed" });
  expect(() =>
    parseConfiguration({ ...base, DEMO_EMAIL: "demo@example.test" }),
  ).toThrow();
});

it("accepts legacy anonymous keys and rejects unsupported values", () => {
  const legacy = exampleLegacyKey("anon");
  const withKey = (key: string) =>
    parseConfiguration({ ...base, SUPABASE_PUBLISHABLE_KEY: key });
  expect(withKey(legacy).SUPABASE_PUBLISHABLE_KEY).toBe(legacy);
  for (const key of [
    "unrecognised".repeat(3),
    "header.invalid-payload.signature",
    exampleLegacyKey("authenticated"),
  ]) {
    expect(() => withKey(key)).toThrow("CONFIGURATION_INVALID");
  }
});
