import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { later } from "../../apps/web/src/features/weeks/later";
type Login = { email: string; password: string };
const local = () =>
  JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
  );
async function memberA(): Promise<Login> {
  return JSON.parse(await readFile(".local/reviewer.json", "utf8"));
}
/** Practice member A starts each journey with no ticks, removed through A's own sign-in. */
async function clearTicks(login: Login) {
  const status = local();
  const client = createClient(status.API_URL, status.ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await client.auth.signInWithPassword(login);
  await client.from("ticks").delete().eq("member_id", data.user!.id);
}
async function practiceMember() {
  const status = local();
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const login = {
    email: "practice-member-b-" + Date.now() + "@example.test",
    password: randomBytes(24).toString("base64url"),
  };
  const created = await admin.auth.admin.createUser({
    ...login,
    email_confirm: true,
  });
  await admin
    .from("members")
    .insert({ member_id: created.data.user!.id, is_practice: true });
  return {
    login,
    remove: () => admin.auth.admin.deleteUser(created.data.user!.id),
  };
}
async function signIn(page: Page, who?: Login) {
  const fixture = who ?? (await memberA());
  await page.goto("/");
  await page.getByLabel("Email address").fill(fixture.email);
  await page.getByLabel("Password", { exact: true }).fill(fixture.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "This week’s recipe, video and job, in one place.",
    }),
  ).toBeVisible();
}
/** Uses the navigation a member sees: the menu on a phone, the side bar on a desktop. */
async function openFromNavigation(page: Page, name: string) {
  const menu = page.getByRole("button", { name: "Open navigation" });
  if (await menu.isVisible()) {
    await menu.click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name, exact: true })
      .click();
  } else
    await page
      .getByRole("complementary", { name: "Workspace" })
      .getByRole("link", { name, exact: true })
      .click();
}
async function noSidewaysScroll(page: Page) {
  const width = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(width.content).toBeLessThanOrEqual(width.viewport);
}
test("weeks are members only and open weeks only, in storage and through the app", async ({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Storage isolation is independent of viewport.",
  );
  execFileSync(process.execPath, ["scripts/weeks-integration.mjs"], {
    stdio: "pipe",
  });
});
test("a member opens This week from Home and sees the recipe, the video and the post", async ({
  page,
}) => {
  await signIn(page);
  const home = page.getByRole("region", { name: "Simple chilli oil" });
  await expect(home).toContainText("Simple chilli oil");
  await page.getByRole("link", { name: "Open this week" }).click();
  await expect(
    page.getByRole("heading", { name: "Simple chilli oil", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /A bowl of noodles/ }),
  ).toBeVisible();
  await expect(page.getByText("25 minutes")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Ingredients" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Method" })).toBeVisible();
  await expect(page.locator("video")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Show your windowsill" }),
  ).toBeVisible();
  await expect(page.getByText("This week's job:")).toBeVisible();
  await noSidewaysScroll(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
test("someone signed out who opens This week directly sees only the sign-in page", async ({
  page,
}) => {
  await page.goto("/this-week");
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  await expect(page.getByText("Simple chilli oil")).toHaveCount(0);
});
test("the video plays in the page and its captions show in step with what is said", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/this-week");
  const captions = page.getByRole("button", { name: "Captions off" });
  await captions.click();
  await expect(
    page.getByRole("button", { name: "Captions on" }),
  ).toHaveAttribute("aria-pressed", "true");
  const video = page.locator("video");
  await video.evaluate(async (v: HTMLVideoElement) => {
    v.muted = true;
    await v.play();
  });
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), {
      timeout: 15000,
    })
    .toBeGreaterThan(1);
  await video.evaluate((v: HTMLVideoElement) => v.pause());
  const cueAt = (seconds: number) =>
    video.evaluate(async (v: HTMLVideoElement, at) => {
      v.currentTime = at;
      await new Promise((resolve) =>
        v.addEventListener("seeked", resolve, { once: true }),
      );
      await new Promise((resolve) => setTimeout(resolve, 250));
      const track = v.textTracks[0];
      return {
        mode: track.mode,
        text: Array.from(track.activeCues ?? [])
          .map((cue) => (cue as VTTCue).text)
          .join(" "),
      };
    }, seconds);
  expect(await cueAt(5)).toEqual({
    mode: "showing",
    text: "Four red chillies, from the shop this week.",
  });
  expect((await cueAt(18)).text).toBe("Small bubbles, not a fry.");
  await page.getByRole("button", { name: "Captions on" }).click();
  await expect(
    page.getByRole("button", { name: "Captions off" }),
  ).toBeVisible();
  expect((await cueAt(5)).mode).toBe("hidden");
});
test("ticks are saved, still there after signing out and in, and only for their member", async ({
  page,
}) => {
  await clearTicks(await memberA());
  await signIn(page);
  await expect(
    page.getByText("0 of 3 done this week", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open this week" }).click();
  for (const name of ["I made it", "I’ve watched it", "I’ve done the job"]) {
    const tick = page.getByRole("checkbox", { name });
    await tick.check();
    await expect(tick).toBeChecked();
  }
  await expect(page.getByText("3 of 3 done")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  await signIn(page);
  await expect(
    page.getByText("3 of 3 done this week", { exact: true }),
  ).toBeVisible();
  await page.goto("/this-week");
  for (const name of ["I made it", "I’ve watched it", "I’ve done the job"])
    await expect(page.getByRole("checkbox", { name })).toBeChecked();
  await page.getByRole("checkbox", { name: "I made it" }).uncheck();
  await expect(page.getByText("2 of 3 done")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: "I made it" }),
  ).not.toBeChecked();
  await page.getByRole("checkbox", { name: "I made it" }).check();
  await page.getByRole("button", { name: "Sign out" }).click();
  const b = await practiceMember();
  try {
    await signIn(page, b.login);
    await expect(
      page.getByText("0 of 3 done this week", { exact: true }),
    ).toBeVisible();
    await page.goto("/this-week");
    for (const name of ["I made it", "I’ve watched it", "I’ve done the job"])
      await expect(page.getByRole("checkbox", { name })).not.toBeChecked();
  } finally {
    await b.remove();
  }
  await clearTicks(await memberA());
});
test("past weeks open with the member's own ticks from that week", async ({
  page,
}) => {
  test.skip(
    !later.pastWeeks,
    "Past weeks waits: not in version 1 of the plan.",
  );
  await clearTicks(await memberA());
  await signIn(page);
  await openFromNavigation(page, "Past weeks");
  await expect(
    page.getByRole("heading", { name: "Every week stays here." }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: /Test recipe: noodles with chilli oil/ })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Test recipe: noodles with chilli oil",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator("video")).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Test post: where are you starting from?",
    }),
  ).toBeVisible();
  await page.getByRole("checkbox", { name: "I’ve done the job" }).check();
  await expect(page.getByText("1 of 3 done")).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "Past weeks" })
    .click();
  await expect(page.getByText("1 of 3 done · Test")).toBeVisible();
  await page.goto("/this-week");
  await expect(page.getByText("0 of 3 done")).toBeVisible();
  await page.goto("/weeks/0");
  await expect(
    page.getByRole("checkbox", { name: "I’ve done the job" }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "I made it" }),
  ).not.toBeChecked();
  await noSidewaysScroll(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.goto("/weeks/999");
  await expect(
    page.getByRole("heading", { name: "That week isn’t here." }),
  ).toBeVisible();
  await clearTicks(await memberA());
});
test("the windowsill starter list and the rescue card open from Home, each on its own page", async ({
  page,
}) => {
  test.skip(
    !later.startPages,
    "The starter list and the rescue card wait: not in version 1 of the plan.",
  );
  await signIn(page);
  const yours = page.getByRole("region", { name: "Yours from the start" });
  await yours
    .getByRole("link", { name: /The windowsill starter list/ })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "The windowsill starter list",
      level: 1,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "What to have" }),
  ).toBeVisible();
  await noSidewaysScroll(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("link", { name: "Home" }).last().click();
  await page
    .getByRole("region", { name: "Yours from the start" })
    .getByRole("link", { name: /The rescue card/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "The rescue card", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Flowers dropping off" }),
  ).toBeVisible();
  await page.goto("/yours/nothing-here");
  await expect(
    page.getByRole("heading", { name: "That page isn’t here." }),
  ).toBeVisible();
});
test("version 1 shows only This week and the weekly post: no Past weeks and no pages from the start", async ({
  page,
}) => {
  test.skip(
    later.pastWeeks || later.startPages,
    "Runs while the plan keeps both out of version 1.",
  );
  await signIn(page);
  await expect(
    page.getByRole("heading", {
      name: "This week’s recipe, video and job, in one place.",
    }),
  ).toBeVisible();
  // Home: no weeks so far, no catch-up card, no pages from the start.
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: "Your weeks so far" }),
  ).toHaveCount(0);
  await expect(
    main.getByRole("heading", { name: "Catch up on past weeks" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Yours from the start" }),
  ).toHaveCount(0);
  await expect(main).not.toContainText(/past weeks|rescue card|starter list/i);
  await expect(main.getByText("Two places to know from day one")).toBeVisible();
  // The menu: no Past weeks.
  const menu = page.getByRole("button", { name: "Open navigation" });
  if (await menu.isVisible()) await menu.click();
  const nav = page.getByRole("navigation", { name: "Main navigation" }).last();
  await expect(nav.getByRole("link", { name: "This week" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Past weeks" })).toHaveCount(0);
  if (await menu.isVisible()) await page.keyboard.press("Escape");
  // Getting started: no step about catching up.
  await page.goto("/guide");
  await expect(
    page.getByRole("heading", { name: "How Chilli works." }),
  ).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(
    /past weeks|rescue card|starter list|catch up/i,
  );
  // Their addresses are not found, and nothing of an earlier week shows.
  for (const path of ["/past-weeks", "/weeks/0", "/yours/rescue-card"]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "Let’s get you back on track." }),
    ).toBeVisible();
    await expect(page.getByText(/noodles with chilli oil/)).toHaveCount(0);
    await expect(page.getByText("Flowers dropping off")).toHaveCount(0);
  }
  await noSidewaysScroll(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
test("a tick that does not save says so, keeps how it was, and saves on Try again", async ({
  page,
  context,
}) => {
  await clearTicks(await memberA());
  await signIn(page);
  await page.goto("/this-week");
  await expect(page.getByText("0 of 3 done")).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("checkbox", { name: "I made it" }).click();
  const tickProblem = page
    .getByRole("alert")
    .filter({ hasText: "That tick didn’t save" });
  await expect(tickProblem).toContainText(
    "That tick didn’t save. Check your connection and try again.",
  );
  await expect(
    page.getByRole("checkbox", { name: "I made it" }),
  ).not.toBeChecked();
  await context.setOffline(false);
  await tickProblem.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("checkbox", { name: "I made it" })).toBeChecked();
  await expect(tickProblem).toHaveCount(0);
  await expect(
    page.locator("label.tick").filter({ hasText: "I made it" }),
  ).toContainText("Done");
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "I made it" })).toBeChecked();
  await clearTicks(await memberA());
});
test("This week that cannot load says so clearly and loads on Try again", async ({
  page,
}) => {
  await signIn(page);
  await page.route("**/api/trpc/**thisWeek**", (route) => route.abort());
  await page.goto("/this-week");
  await expect(page.getByRole("alert")).toContainText(
    "We can’t load this week right now. Nothing you ticked is lost.",
    { timeout: 15000 },
  );
  await expect(page.getByText("Simple chilli oil")).toHaveCount(0);
  await page.unroute("**/api/trpc/**thisWeek**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("heading", { name: "Simple chilli oil", exact: true }),
  ).toBeVisible();
});
test("before any week opens, Home and This week say the first week opens soon", async ({
  page,
}) => {
  const status = local();
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const { data: opened } = await admin
    .from("weeks")
    .select("id, opens_at")
    .lte("opens_at", new Date().toISOString());
  try {
    for (const week of opened ?? [])
      await admin
        .from("weeks")
        .update({ opens_at: new Date(Date.now() + 30 * 864e5).toISOString() })
        .eq("id", week.id);
    await signIn(page);
    await expect(
      page.getByRole("heading", { name: "The first week opens soon." }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Yours from the start" }),
    ).toHaveCount(later.startPages ? 1 : 0);
    await page.goto("/this-week");
    await expect(
      page.getByRole("heading", { name: "The first week opens soon." }),
    ).toBeVisible();
  } finally {
    for (const week of opened ?? [])
      await admin
        .from("weeks")
        .update({ opens_at: week.opens_at })
        .eq("id", week.id);
  }
});
test("a video that will not play says so, and the recipe and post still work", async ({
  page,
}) => {
  await clearTicks(await memberA());
  await signIn(page);
  await page.route("**/weeks/practice-video.*", (route) =>
    route.fulfill({ status: 404, body: "" }),
  );
  await page.goto("/this-week");
  await expect(page.getByRole("alert")).toContainText(
    "The video won’t play right now.",
    {
      timeout: 15000,
    },
  );
  await page.getByRole("checkbox", { name: "I made it" }).check();
  await page.getByRole("checkbox", { name: "I’ve done the job" }).check();
  await expect(page.getByText("2 of 3 done")).toBeVisible();
  await clearTicks(await memberA());
});
test("a sign-in that has run out asks the member to sign in again, and nothing is lost", async ({
  page,
}) => {
  await clearTicks(await memberA());
  await signIn(page);
  await page.goto("/this-week");
  await page.getByRole("checkbox", { name: "I’ve watched it" }).check();
  await expect(page.getByText("1 of 3 done")).toBeVisible();
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage))
      if (key.startsWith("sb-") && key.endsWith("-auth-token")) {
        const session = JSON.parse(localStorage.getItem(key)!);
        session.access_token =
          "ended." + session.access_token.split(".")[1] + ".x";
        localStorage.setItem(key, JSON.stringify(session));
      }
  });
  await page.getByRole("checkbox", { name: "I made it" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Your session has ended. Please sign in again.",
  );
  await page.getByRole("button", { name: "Sign in again" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  await signIn(page);
  await page.goto("/this-week");
  await expect(
    page.getByRole("checkbox", { name: "I’ve watched it" }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "I made it" }),
  ).not.toBeChecked();
  await clearTicks(await memberA());
});
async function linkFor(
  request: import("@playwright/test").APIRequestContext,
  email: string,
) {
  let link = "";
  await expect
    .poll(
      async () => {
        const list = await (
          await request.get("http://127.0.0.1:21923/api/v1/messages")
        ).json();
        const id = list.messages.find((m: { To: { Address: string }[] }) =>
          m.To.some((to) => to.Address === email),
        )?.ID;
        if (!id) return false;
        const mail = await (
          await request.get("http://127.0.0.1:21923/api/v1/message/" + id)
        ).json();
        link =
          mail.HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll("&amp;", "&") ??
          "";
        return link.startsWith("http://127.0.0.1:21921/auth/v1/verify");
      },
      { timeout: 15000 },
    )
    .toBe(true);
  return link;
}
test("a member signs in with an email link and lands on This week; an email with no membership gets the not-active page", async ({
  page,
  request,
}) => {
  const member = await practiceMember();
  const stranger = "not-a-member-" + Date.now() + "@example.test";
  const status = local();
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  try {
    await page.goto("/this-week");
    await page
      .getByRole("button", { name: "Email me a sign-in link instead" })
      .click();
    await page.getByLabel("Email address").fill(member.login.email);
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByRole("status")).toContainText(
      "A sign-in link is on its way to that email.",
    );
    const link = await linkFor(request, member.login.email);
    await page.goto(link);
    await expect(page).toHaveURL(/\/this-week#?$/);
    await expect(
      page.getByRole("heading", { name: "Simple chilli oil", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    // Wait until signing out has finished before opening the used link again.
    await expect(page.getByLabel("Email address")).toBeVisible();
    await page.goto(link);
    await expect(page.getByRole("alert")).toContainText(
      "That sign-in link has expired or was already used. Ask for a new one below.",
    );
    await page.getByLabel("Email address").fill(stranger);
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByRole("status")).toContainText(
      "A sign-in link is on its way to that email.",
    );
    await page.goto(await linkFor(request, stranger));
    await expect(
      page.getByRole("heading", {
        name: "Your Chilli membership isn’t active yet.",
      }),
    ).toBeVisible();
    await expect(page.getByText("Simple chilli oil")).toHaveCount(0);
    await expect(page.locator("video")).toHaveCount(0);
  } finally {
    await member.remove();
    const users = await admin.auth.admin.listUsers({ perPage: 1000 });
    const made = users.data.users.find((u) => u.email === stranger);
    if (made) await admin.auth.admin.deleteUser(made.id);
  }
});
test("keyboard focus is visible on the video as well as the ticks", async ({
  page,
}, testInfo) => {
  test.skip(
    !["desktop", "mobile"].includes(testInfo.project.name),
    "Tab order into native video controls differs in Firefox and Safari; the focus rule is shared.",
  );
  await signIn(page);
  await page.goto("/this-week");
  await page.getByRole("checkbox", { name: "I made it" }).focus();
  let onVideo = false;
  for (let i = 0; i < 12 && !onVideo; i++) {
    await page.keyboard.press("Tab");
    onVideo = await page.evaluate(
      () => document.activeElement?.tagName === "VIDEO",
    );
  }
  expect(onVideo).toBe(true);
  const outline = await page.evaluate(() => {
    const style = getComputedStyle(document.activeElement!);
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
  });
  expect(outline.style).not.toBe("none");
  expect(outline.width).toBeGreaterThanOrEqual(3);
});
