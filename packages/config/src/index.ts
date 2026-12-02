import { z } from "zod";

function isPublishableKey(key: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key)) return true;
  // Legacy Supabase public API keys are JWTs with the anon role.
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key))
    return false;
  try {
    const payload = key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload))?.role === "anon";
  } catch {
    return false;
  }
}

export const configuration = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().refine(isPublishableKey),
  APP_ORIGIN: z.string().url(),
  APP_ENV: z.enum(["local", "uat", "production"]),
  JOINING: z.enum(["closed", "open"]).default("closed"),
  // The public demo only: the one shared member login, shown on the sign-in page by design.
  DEMO_EMAIL: z.string().email().optional(),
  DEMO_PASSWORD: z.string().min(12).optional(),
});
export type Configuration = z.infer<typeof configuration>;
export function parseConfiguration(value: unknown) {
  const parsed = configuration.safeParse(value);
  if (!parsed.success) throw new Error("CONFIGURATION_INVALID");
  const config = parsed.data;
  if (
    config.APP_ENV !== "local" &&
    (!config.SUPABASE_URL.startsWith("https://") ||
      !config.APP_ORIGIN.startsWith("https://"))
  )
    throw new Error("Hosted configuration requires HTTPS.");
  if (
    config.APP_ENV === "local" &&
    !["127.0.0.1", "localhost"].includes(new URL(config.SUPABASE_URL).hostname)
  )
    throw new Error("Local mode requires a local database.");
  if (Boolean(config.DEMO_EMAIL) !== Boolean(config.DEMO_PASSWORD))
    throw new Error("The demo login needs both an email and a password.");
  return config;
}

/** The demo's one-line refusal, shown whenever someone tries to change anything. */
export const demoMessage = "Demo: nothing you do here is saved.";
