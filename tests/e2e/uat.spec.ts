// The user test pack (week 18), as browser checks: one test per script, in the order a member meets them.
// Runs at phone size (390 by 844) and computer size (1440 by 900): pnpm run uat.
// Every person is a test character made up for testing; every sale is a practice message in Gumroad's
// documented format; every photo is a generated TEST PHOTO. Nothing is sent, charged or kept afterwards.
import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { later } from "../../apps/web/src/features/weeks/later";
import {
  admin,
  api,
  bigTestPhoto,
  postDirect,
  postPhoto,
  session,
  testDocument,
  testPhoto,
  weekIds,
} from "./challenge-helpers";
import {
  linkFor,
  membershipsFor,
  practiceSale,
  removeAccount,
  removeMemberships,
  sendToApp,
} from "./gumroad-helpers";
import {
  accessible,
  fillWeek,
  fits,
  inMinutes,
  membersWords,
  packSetUp,
  removeWeeksTitled,
  see,
  signInWithPassword,
} from "./uat-helpers";
const notActive = "Your Chilli membership isn’t active yet.";
const home = "This week’s recipe, video and job, in one place.";
const thisWeekRecipe = "Simple chilli oil";
async function openThisWeek(page: Page) {
  await page.goto("/this-week");
  await expect(
    page.getByRole("heading", { name: thisWeekRecipe, exact: true }),
  ).toBeVisible();
}
async function openMenuItem(page: Page, name: string) {
  const menu = page.getByRole("button", { name: "Open navigation" });
  if (await menu.isVisible()) {
    await menu.click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name, exact: true })
      .click();
  } else
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .first()
      .getByRole("link", { name, exact: true })
      .click();
}
async function clearTicksFor(id: string) {
  await admin().from("ticks").delete().eq("member_id", id);
}
test.describe("User test pack", () => {
  // A script is a whole visit, with several people and pages: longer than one check.
  test.describe.configure({ timeout: 90000 });
  test("Script 1: The paid way in, from a test sale to This week", async ({
    page,
    request,
  }, info) => {
    const pack = await packSetUp(info);
    const buyer = "new.member." + info.project.name + "@example.com";
    await removeMemberships(buyer);
    await removeAccount(buyer);
    try {
      await test.step("Before you start: Priya sends a test sale notice for your email, twice", async () => {
        const sale = practiceSale(pack.product, buyer);
        expect(await sendToApp(pack.key, sale)).toBe(200);
        expect(await sendToApp(pack.key, sale)).toBe(200);
        expect(await membershipsFor(buyer)).toHaveLength(1);
      });
      await test.step("1. Open the test address", async () => {
        await page.goto("/");
        await expect(
          page.getByRole("img", { name: "Chilli Community" }).first(),
        ).toBeVisible();
        await see(page, info, "s01-1-sign-in-page");
        await accessible(page, "the sign-in page");
      });
      await test.step("2. Tap Email me a sign-in link, type your test email and send it", async () => {
        await page
          .getByRole("button", { name: "Email me a sign-in link instead" })
          .click();
        await page.getByLabel("Email address").fill(buyer);
        await page
          .getByRole("button", { name: "Email me a sign-in link" })
          .click();
        await expect(page.getByRole("status")).toContainText(
          "A sign-in link is on its way to that email.",
        );
        await see(page, info, "s01-2-link-on-its-way");
      });
      await test.step("3. Open the email and tap the link", async () => {
        await page.goto(await linkFor(request, buyer));
        await expect(page).toHaveURL(/\/this-week#?$/);
        await expect(
          page.getByRole("heading", { name: thisWeekRecipe, exact: true }),
        ).toBeVisible();
        await expect(page.locator("video")).toBeVisible();
        await expect(
          page.getByRole("heading", { name: "Show your windowsill" }),
        ).toBeVisible();
        await fits(page, "This week");
        await see(page, info, "s01-3-straight-to-this-week");
        await accessible(page, "This week");
      });
    } finally {
      await pack.tidy(buyer);
    }
  });
  test("Script 2: First visit on a phone: find your way around", async ({
    page,
  }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.paidMember("Test Ana");
    try {
      await signInWithPassword(page, ana.login);
      await test.step("1. Look at Home", async () => {
        await page.goto("/");
        await expect(page.getByRole("heading", { name: home })).toBeVisible();
        await expect(
          page.getByText("0 of 3 done this week", { exact: true }),
        ).toBeVisible();
        await fits(page, "Home");
        await membersWords(page, "Home");
        await see(page, info, "s02-1-home");
        await accessible(page, "Home");
      });
      await test.step("2. Tap Open this week", async () => {
        await page.getByRole("link", { name: "Open this week" }).click();
        await expect(
          page.getByRole("heading", { name: thisWeekRecipe, exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("img", { name: /A bowl of noodles/ }),
        ).toBeVisible();
        await expect(page.getByText("25 minutes")).toBeVisible();
        await expect(
          page.getByRole("heading", { name: "Ingredients" }),
        ).toBeVisible();
        await expect(
          page.getByRole("heading", { name: "Method" }),
        ).toBeVisible();
        await fits(page, "This week");
        await see(page, info, "s02-2-this-week");
      });
      await test.step("3. Read the method, then tick I made it", async () => {
        const made = page
          .locator("label.tick")
          .filter({ hasText: "I made it" });
        await made.scrollIntoViewIfNeeded();
        const box = await made.boundingBox();
        expect
          .soft(box!.height, "The tick is easy to hit")
          .toBeGreaterThanOrEqual(44);
        await made.click();
        await expect(made).toContainText("Done");
        await expect(page.getByText("1 of 3 done")).toBeVisible();
        await see(page, info, "s02-3-ticked");
      });
      // Steps 4 and 5 wait with the starter list and the rescue card (not in version 1).
      if (later.startPages) {
        await test.step("4. Go back to Home and open The windowsill starter list", async () => {
          await page.goto("/");
          await page
            .getByRole("link", { name: /The windowsill starter list/ })
            .click();
          await expect(
            page.getByRole("heading", {
              name: "The windowsill starter list",
              level: 1,
            }),
          ).toBeVisible();
          await fits(page, "the starter list");
          await see(page, info, "s02-4-starter-list");
          await accessible(page, "the starter list");
        });
        await test.step("5. Go back to Home and open The rescue card", async () => {
          await page.goto("/");
          await page.getByRole("link", { name: /The rescue card/ }).click();
          await expect(
            page.getByRole("heading", { name: "The rescue card", level: 1 }),
          ).toBeVisible();
          await see(page, info, "s02-5-rescue-card");
        });
      }
      await test.step("6. Open the menu and tap Getting started", async () => {
        await openMenuItem(page, "Getting started");
        await expect(page.getByRole("main")).toBeVisible();
        await page.waitForLoadState("networkidle");
        await membersWords(page, "Getting started");
        await fits(page, "Getting started");
        await see(page, info, "s02-6-getting-started");
        await accessible(page, "Getting started");
      });
      await test.step("7. Open the menu and tap My recipe ideas", async () => {
        await openMenuItem(page, "My recipe ideas");
        await page.waitForLoadState("networkidle");
        await membersWords(page, "My recipe ideas");
        await see(page, info, "s02-7-my-recipe-ideas");
        await accessible(page, "My recipe ideas");
      });
    } finally {
      await pack.tidy();
    }
  });
  test("Script 3: Watch this week's video with captions", async ({
    page,
  }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.paidMember("Test Ana");
    try {
      await signInWithPassword(page, ana.login);
      await openThisWeek(page);
      await test.step("1. Tap Captions off to turn captions on", async () => {
        await page.getByRole("button", { name: "Captions off" }).click();
        await expect(
          page.getByRole("button", { name: "Captions on" }),
        ).toHaveAttribute("aria-pressed", "true");
      });
      await test.step("2. Play the video", async () => {
        const video = page.locator("video");
        await video.scrollIntoViewIfNeeded();
        await video.evaluate(async (v: HTMLVideoElement) => {
          v.muted = true;
          await v.play();
        });
        await expect
          .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
          .toBeGreaterThan(1);
        const cue = await video.evaluate((v: HTMLVideoElement) => {
          const track = v.textTracks[0];
          return {
            mode: track?.mode,
            showing: Array.from(track?.activeCues ?? []).length,
          };
        });
        expect.soft(cue.mode).toBe("showing");
        await see(page, info, "s03-2-video-with-captions");
      });
      await test.step("3. Tick I've watched it", async () => {
        await page.getByRole("checkbox", { name: "I’ve watched it" }).click();
        await expect(page.getByText("1 of 3 done")).toBeVisible();
      });
    } finally {
      await pack.tidy();
    }
  });
  test("Script 4: Tick off the week, sign out and back in", async ({
    page,
  }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.paidMember("Test Ana");
    try {
      await signInWithPassword(page, ana.login);
      await openThisWeek(page);
      await test.step("1. Tick I made it, I've watched it and I've done the job", async () => {
        for (const name of [
          "I made it",
          "I’ve watched it",
          "I’ve done the job",
        ]) {
          await page.getByRole("checkbox", { name }).click();
          await expect(page.getByRole("checkbox", { name })).toBeChecked();
        }
        await expect(page.getByText("3 of 3 done")).toBeVisible();
        await expect(page.getByText("Saving…")).toHaveCount(0);
      });
      await test.step("2. Tap Sign out", async () => {
        await page.getByRole("button", { name: "Sign out" }).last().click();
        await expect(page.getByLabel("Email address")).toBeVisible();
        await see(page, info, "s04-2-signed-out");
      });
      await test.step("3. Sign back in", async () => {
        await signInWithPassword(page, ana.login);
        await page.goto("/");
        await expect(page.getByText("3 of 3 done")).toBeVisible();
        await see(page, info, "s04-3-home-3-of-3");
        await openThisWeek(page);
        for (const name of [
          "I made it",
          "I’ve watched it",
          "I’ve done the job",
        ])
          await expect(page.getByRole("checkbox", { name })).toBeChecked();
      });
    } finally {
      await pack.tidy();
    }
  });
  test("Script 5: Add your name", async ({ page }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.notPaid("");
    await sendToApp(pack.key, practiceSale(pack.product, ana.login.email));
    try {
      await signInWithPassword(page, ana.login);
      await test.step("1. Open the menu and tap My account", async () => {
        await openMenuItem(page, "My account");
        await expect(page.getByLabel("Your name")).toBeVisible();
        await membersWords(page, "My account");
        await fits(page, "My account");
        await see(page, info, "s05-1-my-account");
        await accessible(page, "My account");
      });
      await test.step("2. Type your name and tap Save changes", async () => {
        await page.getByLabel("Your name").fill("Ana Test");
        await page.getByRole("button", { name: "Save changes" }).click();
        await expect(
          page.getByText("Your details have been saved."),
        ).toBeVisible();
      });
      await test.step("3. Go to Home", async () => {
        await page.goto("/");
        await expect(page.getByText("WELCOME, ANA")).toBeVisible();
        await see(page, info, "s05-3-home-with-name");
      });
    } finally {
      await pack.tidy();
    }
  });
  test("Script 6: Post your photo to the week's challenge", async ({
    page,
  }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.paidMember("Test Ana");
    const caption =
      "Test post: my windowsill faces south (" + info.project.name + ")";
    try {
      await signInWithPassword(page, ana.login);
      await openThisWeek(page);
      const posts = page.getByRole("region", { name: "The week’s posts" });
      await test.step("1. Scroll to The week's posts", async () => {
        await posts.scrollIntoViewIfNeeded();
        await expect(
          posts.getByRole("button", { name: "Post your photo" }),
        ).toBeVisible();
        await see(page, info, "s06-1-the-weeks-posts");
      });
      await test.step("2. Tap Post your photo, choose a big phone photo, say something and tap Post", async () => {
        await postPhoto(page, await bigTestPhoto(page), caption);
        await expect(
          posts.getByText("Posted to this week’s challenge."),
        ).toBeVisible();
      });
      await test.step("3. Look at the top of the week's posts", async () => {
        const first = posts.getByRole("listitem").first();
        await expect(first).toContainText(caption);
        await expect(first).toContainText("Test Ana");
        await expect(first).toContainText("0 chillies");
        await expect(first.getByRole("img")).toBeVisible();
        await fits(page, "the week's posts");
        await first.scrollIntoViewIfNeeded();
        await see(page, info, "s06-3-posted");
        await accessible(page, "This week with a post");
      });
    } finally {
      await pack.tidy();
    }
  });
  test("Script 7: See the others' posts and give a chilli", async ({
    page,
  }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.paidMember("Test Ana");
    const ben = await pack.paidMember("Test Ben");
    const { thisWeek } = await weekIds();
    const caption = "Test post by Ana for chillies (" + info.project.name + ")";
    try {
      const a = await session(ana.login);
      const sent = await postDirect(
        a.token,
        { weekId: thisWeek, caption },
        { bytes: await readFile(testPhoto), type: "image/jpeg" },
      );
      expect.soft(sent.status, "Ana, a paying member, can post").toBe(201);
      await signInWithPassword(page, ben.login);
      await openThisWeek(page);
      const post = page.getByRole("listitem").filter({ hasText: caption });
      await test.step("1. Scroll to The week's posts and find Ana's post", async () => {
        await expect(post).toBeVisible();
        await expect(post).toContainText("Test Ana");
        await post.scrollIntoViewIfNeeded();
        await see(page, info, "s07-1-anas-post");
      });
      await test.step("2. Tap the chilli under Ana's post", async () => {
        await post.getByRole("button", { name: "Chilli" }).click();
        await expect(post).toContainText("1 chilli");
        await expect(post).not.toContainText("Saving…");
      });
      await test.step("3. Reload the page", async () => {
        await page.reload();
        await expect(post).toContainText("1 chilli");
        await see(page, info, "s07-3-one-chilli");
      });
      await test.step("4. Tap the chilli again", async () => {
        await post.getByRole("button", { name: "Chilli" }).click();
        await expect(post).toContainText("0 chillies");
      });
    } finally {
      await pack.tidy();
    }
  });
  test("Script 8: Remove your own post", async ({ page, browser }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.paidMember("Test Ana");
    const ben = await pack.paidMember("Test Ben");
    const { thisWeek } = await weekIds();
    const caption = "Test post to remove (" + info.project.name + ")";
    const other = await browser.newContext({ ...info.project.use });
    try {
      const a = await session(ana.login);
      expect
        .soft(
          (
            await postDirect(
              a.token,
              { weekId: thisWeek, caption },
              { bytes: await readFile(testPhoto), type: "image/jpeg" },
            )
          ).status,
          "Ana, a paying member, can post",
        )
        .toBe(201);
      await signInWithPassword(page, ana.login);
      await openThisWeek(page);
      const mine = page.getByRole("listitem").filter({ hasText: caption });
      await test.step("1. Find your post and tap Remove", async () => {
        await mine.getByRole("button", { name: "Remove" }).click();
        await expect(
          page.getByRole("alertdialog", { name: "Remove your post?" }),
        ).toBeVisible();
        await see(page, info, "s08-1-confirm");
      });
      await test.step("2. Tap Remove post", async () => {
        await page
          .getByRole("alertdialog")
          .getByRole("button", { name: "Remove post" })
          .click();
        await expect(page.getByText(caption)).toHaveCount(0);
      });
      await test.step("3. Ben reloads This week", async () => {
        const pageB = await other.newPage();
        await signInWithPassword(pageB, ben.login);
        await openThisWeek(pageB);
        await expect(
          pageB.getByRole("region", { name: "The week’s posts" }),
        ).toBeVisible();
        await expect(pageB.getByText(caption)).toHaveCount(0);
      });
    } finally {
      await other.close();
      await pack.tidy();
    }
  });
  test("Script 9: Catch up on past weeks", async ({ page }, info) => {
    test.skip(
      !later.pastWeeks,
      "Past weeks waits: not in version 1 of the plan.",
    );
    const pack = await packSetUp(info);
    const ben = await pack.paidMember("Test Ben");
    try {
      const { testWeek } = await weekIds();
      await admin()
        .from("ticks")
        .insert({ member_id: ben.id, week_id: testWeek, thing: "recipe" });
      await signInWithPassword(page, ben.login);
      await test.step("1. Tap Past weeks", async () => {
        await openMenuItem(page, "Past weeks");
        await expect(page.locator(".past-week").first()).toContainText(
          "1 of 3 done",
        );
        await see(page, info, "s09-1-past-weeks");
        await accessible(page, "Past weeks");
      });
      await test.step("2. Tap the earlier week", async () => {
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
          page.getByRole("checkbox", { name: "I made it" }),
        ).toBeChecked();
        await fits(page, "a past week");
        await see(page, info, "s09-2-past-week");
      });
    } finally {
      await clearTicksFor(ben.id);
      await pack.tidy();
    }
  });
  test("Script 10: Not a member yet", async ({ page }, info) => {
    const pack = await packSetUp(info);
    const sam = await pack.notPaid("Test Sam");
    try {
      await test.step("1. Sign in with an email that has bought nothing", async () => {
        await signInWithPassword(page, sam.login);
        await expect(
          page.getByRole("heading", { name: notActive }),
        ).toBeVisible();
        await expect(
          page.getByText(
            "Priya will tell you the date and send you the link to join.",
          ),
        ).toBeVisible();
        await expect(page.getByText(thisWeekRecipe)).toHaveCount(0);
        await fits(page, "the not-active page");
        await see(page, info, "s10-1-not-active");
        await accessible(page, "the not-active page");
      });
      await test.step("2. Open the This week address directly", async () => {
        await page.goto("/this-week");
        await expect(
          page.getByRole("heading", { name: notActive }),
        ).toBeVisible();
        await expect(page.locator("video")).toHaveCount(0);
      });
    } finally {
      await pack.tidy();
    }
  });
  test("Script 11: Priya adds next week and schedules it", async ({
    page,
    browser,
  }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.paidMember("Test Ana");
    const title =
      "Test recipe: chilli eggs " + info.project.name + " " + Date.now();
    const other = await browser.newContext({ ...info.project.use });
    try {
      await signInWithPassword(page, pack.founder.login);
      await test.step("1. Open the menu and tap Priya's area", async () => {
        await openMenuItem(page, "Priya’s area");
        await expect(
          page.getByRole("heading", { name: "Priya’s area", level: 1 }),
        ).toBeVisible();
        await see(page, info, "s11-1-founder-area");
        await accessible(page, "Priya's area");
      });
      await test.step("2. Tap Add next week and fill in every part, opening in five minutes", async () => {
        await page.getByRole("link", { name: "Add next week" }).click();
        await fillWeek(page, title, await inMinutes(page, 5));
        await fits(page, "Add next week");
        await see(page, info, "s11-2-add-next-week");
        await accessible(page, "Add next week");
      });
      await test.step("3. Tap Save and schedule", async () => {
        await page.getByRole("button", { name: "Save and schedule" }).click();
        const row = page.getByRole("listitem").filter({ hasText: title });
        await expect(row).toContainText(
          /Scheduled: opens \w+day \d{1,2} \w+, \d{1,2}:\d{2}/,
        );
        await row.scrollIntoViewIfNeeded();
        await see(page, info, "s11-3-scheduled");
      });
      await test.step("4. Ana opens This week", async () => {
        const pageA = await other.newPage();
        await signInWithPassword(pageA, ana.login);
        await openThisWeek(pageA);
        await expect(pageA.getByText(title)).toHaveCount(0);
      });
    } finally {
      await other.close();
      await removeWeeksTitled(title);
      await pack.tidy();
    }
  });
  test("Script 12: When Priya leaves something out", async ({ page }, info) => {
    const pack = await packSetUp(info);
    const title =
      "Test recipe: missing parts " + info.project.name + " " + Date.now();
    try {
      await signInWithPassword(page, pack.founder.login);
      await page.goto("/founder-area/add-week");
      await test.step("1. Fill in everything except the video's address and the opening time, and tap Save and schedule", async () => {
        await fillWeek(page, title, null, "");
        await page.getByRole("button", { name: "Save and schedule" }).click();
        await expect(page.getByRole("alert")).toContainText(
          "Add these before saving: the video's address and the opening time.",
        );
        await see(page, info, "s12-1-what-is-missing");
      });
      await test.step("2. Look at what you typed", async () => {
        await expect(
          page
            .getByRole("group", { name: "The recipe" })
            .getByLabel("Title", { exact: true }),
        ).toHaveValue(title);
        await expect(
          page.getByRole("img", { name: "The recipe photo you chose" }),
        ).toBeVisible();
        const { data } = await admin()
          .from("weeks")
          .select("id")
          .eq("recipe->>title", title);
        expect(data).toEqual([]);
      });
      await test.step("3. Choose an opening time yesterday and tap Save and schedule", async () => {
        await page
          .getByLabel("The video’s address")
          .fill("/weeks/practice-video.mp4");
        await page.getByLabel("Opens on").fill(await inMinutes(page, -60 * 24));
        await page.getByRole("button", { name: "Save and schedule" }).click();
        await expect(page.getByRole("alert")).toContainText(
          "Choose an opening time from now on.",
        );
      });
    } finally {
      await removeWeeksTitled(title);
      await pack.tidy();
    }
  });
  test("Script 13: The week moves on", async ({ page, browser }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.paidMember("Test Ana");
    const title =
      "Test recipe: next week " + info.project.name + " " + Date.now();
    const caption = "Test post from last week (" + info.project.name + ")";
    const other = await browser.newContext({ ...info.project.use });
    try {
      const { thisWeek } = await weekIds();
      await admin()
        .from("ticks")
        .insert([
          { member_id: ana.id, week_id: thisWeek, thing: "recipe" },
          { member_id: ana.id, week_id: thisWeek, thing: "video" },
        ]);
      const a = await session(ana.login);
      expect
        .soft(
          (
            await postDirect(
              a.token,
              { weekId: thisWeek, caption },
              { bytes: await readFile(testPhoto), type: "image/jpeg" },
            )
          ).status,
          "Ana, a paying member, can post",
        )
        .toBe(201);
      await signInWithPassword(page, pack.founder.login);
      await page.goto("/founder-area/add-week");
      await fillWeek(page, title, await inMinutes(page, 5));
      await page.getByRole("button", { name: "Save and schedule" }).click();
      await expect(
        page.getByRole("listitem").filter({ hasText: title }),
      ).toContainText("Scheduled");
      // The opening time passes. For the automated run the clock is moved on in the practice database;
      // the founder's click-through waits for it.
      await admin()
        .from("weeks")
        .update({ opens_at: new Date(Date.now() - 1000).toISOString() })
        .eq("recipe->>title", title);
      const pageA = await other.newPage();
      await signInWithPassword(pageA, ana.login);
      await test.step("1. After the opening time, Ana reloads Home", async () => {
        await pageA.goto("/");
        await expect(pageA.getByText(title)).toBeVisible();
        await see(pageA, info, "s13-1-new-week-on-home");
      });
      await test.step("2. Ana taps Open this week", async () => {
        await pageA.getByRole("link", { name: "Open this week" }).click();
        await expect(
          pageA.getByRole("heading", { name: title, exact: true }),
        ).toBeVisible();
      });
      if (later.pastWeeks) {
        await test.step("3. Ana taps Past weeks", async () => {
          await openMenuItem(pageA, "Past weeks");
          const top = pageA.locator(".past-week").first();
          await expect(top).toContainText(thisWeekRecipe);
          await expect(top).toContainText("2 of 3 done");
          await see(pageA, info, "s13-3-past-weeks");
        });
        await test.step("4. Ana opens last week", async () => {
          await pageA.locator(".past-week").first().click();
          await expect(
            pageA.getByRole("checkbox", { name: "I made it" }),
          ).toBeChecked();
          await expect
            .soft(pageA.getByRole("listitem").filter({ hasText: caption }))
            .toBeVisible();
          await see(pageA, info, "s13-4-last-week-kept");
        });
      } else {
        // Version 1 has no Past weeks: the new week starts fresh, and last week's post stays with last week.
        await test.step("3. Ana sees the new week start with nothing ticked", async () => {
          await expect(
            pageA.getByText("0 of 3 done this week", { exact: true }),
          ).toBeVisible();
          await expect(
            pageA.getByRole("listitem").filter({ hasText: caption }),
          ).toHaveCount(0);
          await see(pageA, info, "s13-3-new-week-fresh");
        });
      }
    } finally {
      await other.close();
      await removeWeeksTitled(title);
      await clearTicksFor(ana.id);
      await pack.tidy();
    }
  });
  test("Script 14: Gumroad messages that must change nothing", async ({
    page,
  }, info) => {
    const pack = await packSetUp(info);
    const ben = await pack.paidMember("Test Ben");
    const stranger =
      "uat-stranger-" + info.project.name + "-" + Date.now() + "@example.test";
    try {
      await test.step("1. Priya sends Ben's test sale notice a second time", async () => {
        expect(await sendToApp(pack.key, ben.sale)).toBe(200);
      });
      await test.step("2. Priya sends a test notice to a wrong address, and one for another product", async () => {
        const wrong = pack.key.replace(/.$/, (c) => (c === "0" ? "1" : "0"));
        expect(
          await sendToApp(wrong, practiceSale(pack.product, stranger)),
        ).toBe(404);
        expect(
          await sendToApp(
            pack.key,
            practiceSale("another-product", stranger, {
              short_product_id: "another",
            }),
          ),
        ).toBe(404);
      });
      await test.step("3. Open the members list in Priya's area", async () => {
        await signInWithPassword(page, pack.founder.login);
        await page.goto("/founder-area/members");
        const list = page.getByRole("region", { name: "The members list" });
        await expect(
          list.getByRole("listitem").filter({ hasText: ben.login.email }),
        ).toHaveCount(1);
        await expect(list.getByText(stranger)).toHaveCount(0);
        await fits(page, "the members list");
        await see(page, info, "s14-3-members-list");
        await accessible(page, "the members list");
      });
    } finally {
      await pack.tidy(stranger);
    }
  });
  test("Script 15: A refund ends access", async ({ page }, info) => {
    const pack = await packSetUp(info);
    const ben = await pack.paidMember("Test Ben");
    try {
      await signInWithPassword(page, ben.login);
      await openThisWeek(page);
      await test.step("1. Priya sends a test refund notice for Ben's sale", async () => {
        const refund = {
          ...ben.sale,
          resource_name: "refund",
          refunded: "true",
        };
        expect(await sendToApp(pack.key, refund)).toBe(200);
      });
      await test.step("2. Ben reloads the app", async () => {
        await page.reload();
        await expect(
          page.getByRole("heading", { name: notActive }),
        ).toBeVisible();
        await expect(page.getByText(thisWeekRecipe)).toHaveCount(0);
        await see(page, info, "s15-2-refunded");
      });
    } finally {
      await pack.tidy();
    }
  });
  test("Script 16: Privacy between members", async ({
    page,
    browser,
  }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.paidMember("Test Ana");
    const ben = await pack.paidMember("Test Ben");
    const sam = await pack.notPaid("Test Sam");
    const { thisWeek } = await weekIds();
    const caption = "Test post only members see (" + info.project.name + ")";
    const other = await browser.newContext({ ...info.project.use });
    try {
      await admin()
        .from("ticks")
        .insert({ member_id: ana.id, week_id: thisWeek, thing: "recipe" });
      const a = await session(ana.login);
      const id = crypto.randomUUID();
      expect
        .soft(
          (
            await postDirect(
              a.token,
              { id, weekId: thisWeek, caption },
              { bytes: await readFile(testPhoto), type: "image/jpeg" },
            )
          ).status,
          "Ana, a paying member, can post",
        )
        .toBe(201);
      await test.step("1. Signed out, open the This week address and the address of Ana's photo", async () => {
        const out = await other.newPage();
        await out.goto("/this-week");
        await expect(
          out.getByRole("heading", { name: "Welcome back." }),
        ).toBeVisible();
        await expect(out.getByText(thisWeekRecipe)).toHaveCount(0);
        await see(out, info, "s16-1-signed-out");
        const photo = await fetch(api + "/challenge/photos/" + id);
        expect(photo.status).not.toBe(200);
        await out.close();
      });
      await test.step("2. As Sam, who has not paid, open This week and Priya's area", async () => {
        await signInWithPassword(page, sam.login);
        await page.goto("/this-week");
        await expect(
          page.getByRole("heading", { name: notActive }),
        ).toBeVisible();
        await expect(page.getByText(caption)).toHaveCount(0);
        await page.goto("/founder-area");
        await expect(page.getByText("Every week")).toHaveCount(0);
      });
      await test.step("3. As Ben, open This week and look at the ticks and Ana's post", async () => {
        await page
          .getByRole("button", { name: /Sign out/ })
          .last()
          .click();
        await signInWithPassword(page, ben.login);
        await openThisWeek(page);
        await expect(
          page.getByRole("checkbox", { name: "I made it" }),
        ).not.toBeChecked();
        await expect(page.getByText("0 of 3 done")).toBeVisible();
        const post = page.getByRole("listitem").filter({ hasText: caption });
        await expect.soft(post).toBeVisible();
        await expect(post.getByRole("button", { name: "Remove" })).toHaveCount(
          0,
        );
        await see(page, info, "s16-3-ben-sees-his-own-ticks");
      });
      await test.step("4. As Ben, open the Priya's area address", async () => {
        await page.goto("/founder-area");
        await expect(
          page.getByRole("heading", {
            name: "Priya’s area is not for members.",
          }),
        ).toBeVisible();
        await expect(page.getByText("Every week")).toHaveCount(0);
        await see(page, info, "s16-4-not-for-members");
        await page.goto("/founder-area/members");
        await expect(page.getByText(ana.login.email)).toHaveCount(0);
      });
    } finally {
      await other.close();
      await clearTicksFor(ana.id);
      await pack.tidy();
    }
  });
  test("Script 17: When something goes wrong", async ({
    page,
    context,
  }, info) => {
    const pack = await packSetUp(info);
    const ana = await pack.paidMember("Test Ana");
    const caption =
      "Test post sent with no connection (" + info.project.name + ")";
    try {
      await signInWithPassword(page, ana.login);
      await openThisWeek(page);
      await test.step("1. With the connection off, tick I made it", async () => {
        await context.setOffline(true);
        await page.getByRole("checkbox", { name: "I made it" }).click();
        const problem = page
          .getByRole("alert")
          .filter({ hasText: "That tick didn’t save" });
        await expect(problem).toBeVisible();
        await see(page, info, "s17-1-tick-not-saved");
        await context.setOffline(false);
        await problem.getByRole("button", { name: "Try again" }).click();
        await expect(
          page.getByRole("checkbox", { name: "I made it" }),
        ).toBeChecked();
      });
      const posts = page.getByRole("region", { name: "The week’s posts" });
      await test.step("2. Tap Post your photo and choose a document instead of a photo", async () => {
        await posts.getByRole("button", { name: "Post your photo" }).click();
        await posts.locator('input[type="file"]').setInputFiles(testDocument());
        await expect(posts.getByRole("alert")).toContainText("Only photos");
        await see(page, info, "s17-2-only-photos");
      });
      await test.step("3. Choose a photo, say something, turn the connection off and tap Post", async () => {
        await posts.locator('input[type="file"]').setInputFiles(testPhoto);
        await posts.getByLabel("Say something (optional)").fill(caption);
        await context.setOffline(true);
        await posts.getByRole("button", { name: "Post", exact: true }).click();
        await expect(posts.getByRole("alert")).toContainText(
          "Your post didn’t send.",
        );
        await expect(posts.getByLabel("Say something (optional)")).toHaveValue(
          caption,
        );
        await see(page, info, "s17-3-post-not-sent");
      });
      await test.step("4. Turn the connection back on and tap Try again", async () => {
        await context.setOffline(false);
        await posts.getByRole("button", { name: "Try again" }).click();
        await expect(
          posts.getByRole("listitem").filter({ hasText: caption }),
        ).toHaveCount(1);
      });
      await test.step("5. Start another post, then go back to Home halfway", async () => {
        await posts.getByRole("button", { name: "Post your photo" }).click();
        await posts.locator('input[type="file"]').setInputFiles(testPhoto);
        await posts
          .getByLabel("Say something (optional)")
          .fill("Half-finished test post");
        await page.goto("/");
        await expect(page.getByRole("heading", { name: home })).toBeVisible();
        await openThisWeek(page);
        await expect(page.getByText("Half-finished test post")).toHaveCount(0);
      });
    } finally {
      await context.setOffline(false);
      await clearTicksFor(ana.id);
      await pack.tidy();
    }
  });
});
