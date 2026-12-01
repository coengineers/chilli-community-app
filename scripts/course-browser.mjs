import { createClient } from "@supabase/supabase-js";
import { chromium, expect } from "@playwright/test";
import { origin } from "./course-local.mjs";

export { expect, origin };

export async function launch() {
  return chromium.launch({
    channel: "chrome",
    args: ["--disable-background-networking", "--disable-component-update"],
  });
}

export async function localContext(browser, width, options = {}) {
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 640 : 800 },
    deviceScaleFactor: 2,
    hasTouch: width === 390,
    colorScheme: "light",
    ...options,
  });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.hostname === "127.0.0.1" || url.protocol === "file:"
      ? route.continue()
      : route.abort();
  });
  return context;
}

export async function signIn(page, stack, name) {
  await page.locator("#email").waitFor();
  const client = createClient(stack.database, stack.publicKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { email, password } = stack.accounts[name];
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.session) throw new Error("Local session could not start.");
  const storageKey =
    "sb-" + new URL(stack.database).hostname.split(".")[0] + "-auth-token";
  await page.evaluate(
    ({ storageKey, session }) => {
      localStorage.setItem(storageKey, JSON.stringify(session));
      const channel = new BroadcastChannel(storageKey);
      channel.postMessage({ event: "SIGNED_IN", session });
      channel.close();
    },
    { storageKey, session: data.session },
  );
  await page.locator("#main-content").waitFor();
}

export async function signOut(page) {
  await page
    .locator(".main-footer")
    .getByRole("button", { name: "Sign out" })
    .click();
  await page.getByRole("heading", { name: "Welcome back." }).waitFor();
}

export const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });
export const tick = (page, section) =>
  page.locator("#the-" + section).getByRole("checkbox");

export async function setTick(page, section) {
  const control = tick(page, section);
  await control.check();
  await expect(control).toBeEnabled();
  await expect(control).toBeChecked();
}

export const tomCaption =
  "That’s him, on the bathroom windowsill. Still no flowers. Can everyone see this, or just the club?";
