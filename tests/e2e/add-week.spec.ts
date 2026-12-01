// Adding next week (Epic 3): Priya's area, practice founder and practice content only.
// Every practice week is removed afterwards, with its photo.
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { later } from "../../apps/web/src/features/weeks/later";
import {
  admin,
  api,
  memberA,
  noSidewaysScroll,
  session,
  signIn,
  testDocument,
  testPhoto,
} from "./challenge-helpers";
import { practiceFounder } from "./gumroad-helpers";
const captions = "apps/web/public/weeks/practice-video.vtt";
/** A local date and time for the form, minutes from now, in the browser's own time zone. */
async function inMinutes(page: Page, minutes: number) {
  return page.evaluate((m) => {
    const d = new Date(Date.now() + m * 60000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return (
      d.getFullYear() +
      "-" +
      pad(d.getMonth() + 1) +
      "-" +
      pad(d.getDate()) +
      "T" +
      pad(d.getHours()) +
      ":" +
      pad(d.getMinutes())
    );
  }, minutes);
}
async function fillWeek(page: Page, title: string, opens: string | null) {
  await page
    .getByRole("group", { name: "The recipe" })
    .getByLabel("Title", { exact: true })
    .fill(title);
  await page
    .getByLabel("A short line under the title")
    .fill("A practice recipe for the checks.");
  await page.getByLabel("The photo", { exact: true }).setInputFiles(testPhoto);
  await expect(
    page.getByRole("img", { name: "The recipe photo you chose" }),
  ).toBeVisible();
  await page
    .getByLabel("What the photo shows")
    .fill("A practice test photo of a windowsill.");
  await page.getByLabel("Time", { exact: true }).fill("20 minutes");
  await page.getByLabel("Makes", { exact: true }).fill("2 bowls");
  await page
    .getByLabel("Ingredients")
    .fill("2 practice chillies\n1 practice onion");
  await page.getByLabel("Method").fill("Chop them.\nCook them gently.");
  const video = page.getByRole("group", { name: "The video" });
  await video.getByLabel("Title", { exact: true }).fill("Practice video");
  await page.getByLabel("How long it is").fill("30 seconds");
  await page
    .getByLabel("The video’s address")
    .fill("/weeks/practice-video.mp4");
  await page.getByLabel("Captions file").setInputFiles(captions);
  await expect(page.getByText("practice-video.vtt")).toBeVisible();
  const post = page.getByRole("group", { name: "The challenge post" });
  await post
    .getByLabel("Title", { exact: true })
    .fill("Practice: show your pot");
  await page
    .getByLabel("The week’s job")
    .fill("A practice job for the checks.");
  if (opens) await page.getByLabel("Opens on").fill(opens);
}
async function removeWeeksTitled(title: string) {
  const db = admin();
  const { data } = await db
    .from("weeks")
    .select("id")
    .eq("recipe->>title", title);
  for (const week of data ?? []) {
    await db.storage.from("week-photos").remove([week.id + "/recipe"]);
    await db.from("weeks").delete().eq("id", week.id);
  }
}
test("the founder adds next week and schedules it; members still see this week, and it opens on its own", async ({
  page,
  browser,
}, testInfo) => {
  test.skip(
    !["desktop", "mobile"].includes(testInfo.project.name),
    "Checked at phone and desktop size.",
  );
  const founder = await practiceFounder();
  const title = "Practice recipe " + testInfo.project.name + " " + Date.now();
  try {
    await signIn(page, founder.login);
    await page.goto("/founder-area");
    await page.getByRole("link", { name: "Add next week" }).click();
    await expect(
      page.getByRole("heading", { name: "Add next week", level: 1 }),
    ).toBeVisible();
    await fillWeek(page, title, await inMinutes(page, 5));
    await noSidewaysScroll(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Save and schedule" }).click();
    await expect(
      page.getByRole("heading", { name: "Priya’s area", level: 1 }),
    ).toBeVisible();
    const row = page.getByRole("listitem").filter({ hasText: title });
    await expect(row).toContainText(
      /Scheduled: opens \w+day \d{1,2} \w+, \d{1,2}:\d{2}/,
    );
    // A member still sees this week, and cannot open the scheduled one.
    const memberPage = await (await browser.newContext()).newPage();
    await signIn(memberPage, await memberA());
    await memberPage.goto("/this-week");
    await expect(
      memberPage.getByRole("heading", {
        name: "Simple chilli oil",
        exact: true,
      }),
    ).toBeVisible();
    await expect(memberPage.getByText(title)).toHaveCount(0);
    const { data: week } = await admin()
      .from("weeks")
      .select("id, number")
      .eq("recipe->>title", title)
      .single();
    const asMember = await session(await memberA());
    const photo = await fetch(api + "/weeks/" + week!.id + "/photo", {
      headers: { Authorization: "Bearer " + asMember.token },
    });
    expect(photo.status).toBe(404);
    // Its opening time passes (moved on for the check): it becomes This week, in place of last week.
    await admin()
      .from("weeks")
      .update({ opens_at: new Date(Date.now() - 1000).toISOString() })
      .eq("id", week!.id);
    await memberPage.goto("/");
    await expect(memberPage.getByText(title)).toBeVisible();
    await memberPage.goto("/this-week");
    await expect(
      memberPage.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(
      memberPage.getByRole("img", {
        name: "A practice test photo of a windowsill.",
      }),
    ).toBeVisible();
    await expect(memberPage.getByText("Illustrative")).toHaveCount(0);
    await memberPage.getByRole("button", { name: /Captions/ }).click();
    await expect(
      memberPage.getByRole("button", { name: "Captions on" }),
    ).toBeVisible();
    if (later.pastWeeks) {
      await memberPage.goto("/past-weeks");
      await expect(memberPage.locator(".past-week").first()).toContainText(
        "Simple chilli oil",
      );
    } else
      await expect(memberPage.getByText("Simple chilli oil")).toHaveCount(0);
    await memberPage.context().close();
  } finally {
    await removeWeeksTitled(title);
    await founder.remove();
  }
});
test("saving with no video and no opening time names what is missing, and keeps what was typed", async ({
  page,
}, testInfo) => {
  const founder = await practiceFounder();
  const title = "Practice missing " + testInfo.project.name + " " + Date.now();
  try {
    await signIn(page, founder.login);
    await page.goto("/founder-area/add-week");
    await fillWeek(page, title, null);
    await page.getByLabel("The video’s address").fill("");
    await page.getByRole("button", { name: "Save and schedule" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Add these before saving: the video's address and the opening time.",
    );
    await expect(
      page
        .getByRole("group", { name: "The recipe" })
        .getByLabel("Title", { exact: true }),
    ).toHaveValue(title);
    await expect(page.getByLabel("Method")).toHaveValue(
      "Chop them.\nCook them gently.",
    );
    await expect(
      page.getByRole("img", { name: "The recipe photo you chose" }),
    ).toBeVisible();
    await noSidewaysScroll(page);
    const { data } = await admin()
      .from("weeks")
      .select("id")
      .eq("recipe->>title", title);
    expect(data).toEqual([]);
  } finally {
    await removeWeeksTitled(title);
    await founder.remove();
  }
});
test("the wrong files and an opening time in the past are refused, and nothing typed is lost", async ({
  page,
}, testInfo) => {
  test.skip(
    !["desktop", "mobile"].includes(testInfo.project.name),
    "Checked at phone and desktop size.",
  );
  const founder = await practiceFounder();
  const title =
    "Practice wrong files " + testInfo.project.name + " " + Date.now();
  try {
    await signIn(page, founder.login);
    await page.goto("/founder-area/add-week");
    await fillWeek(page, title, await inMinutes(page, -24 * 60));
    await page
      .getByLabel("The photo", { exact: true })
      .setInputFiles(testDocument());
    await expect(page.getByRole("alert")).toContainText(
      "Only photos can be used. Choose a JPG, PNG or WebP photo.",
    );
    await page
      .getByLabel("The photo", { exact: true })
      .setInputFiles(testPhoto);
    await page.getByLabel("Captions file").setInputFiles(testPhoto);
    await expect(page.getByRole("alert")).toContainText(
      "Choose a captions file: .vtt or .srt.",
    );
    await page.getByLabel("Captions file").setInputFiles(captions);
    await page.getByRole("button", { name: "Save and schedule" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Choose an opening time from now on.",
    );
    await expect(page.getByLabel("Ingredients")).toHaveValue(
      "2 practice chillies\n1 practice onion",
    );
    const { data } = await admin()
      .from("weeks")
      .select("id")
      .eq("recipe->>title", title);
    expect(data).toEqual([]);
  } finally {
    await removeWeeksTitled(title);
    await founder.remove();
  }
});
test("a week that does not save says so, keeps everything, and saves once on Try again", async ({
  page,
}, testInfo) => {
  test.skip(
    !["desktop", "mobile"].includes(testInfo.project.name),
    "Checked at phone and desktop size.",
  );
  const founder = await practiceFounder();
  const title = "Practice offline " + testInfo.project.name + " " + Date.now();
  try {
    await signIn(page, founder.login);
    await page.goto("/founder-area/add-week");
    await fillWeek(page, title, await inMinutes(page, 60));
    await page.route("**/api/weeks", (route) =>
      route.abort("internetdisconnected"),
    );
    await page.getByRole("button", { name: "Save and schedule" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Your week didn’t save. Check your connection and try again.",
    );
    await expect(
      page
        .getByRole("group", { name: "The recipe" })
        .getByLabel("Title", { exact: true }),
    ).toHaveValue(title);
    await page.unroute("**/api/weeks");
    // The answer is lost on the way back once: the week is kept, and Try again keeps it once.
    let lost = false;
    await page.route("**/api/weeks", async (route) => {
      if (lost) return route.continue();
      lost = true;
      await route.fetch();
      await route.abort("internetdisconnected");
    });
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Your week didn’t save.",
    );
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(
      page.getByRole("heading", { name: "Priya’s area", level: 1 }),
    ).toBeVisible();
    const { data } = await admin()
      .from("weeks")
      .select("id")
      .eq("recipe->>title", title);
    expect(data).toHaveLength(1);
  } finally {
    await removeWeeksTitled(title);
    await founder.remove();
  }
});
test("adding a week and its photo are the founder's alone, by the app and straight to storage", async ({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Storage rules are independent of the browser.",
  );
  const a = await session(await memberA());
  const form = new FormData();
  form.set("id", crypto.randomUUID());
  form.set(
    "week",
    JSON.stringify({ opensAt: new Date(Date.now() + 864e5).toISOString() }),
  );
  const asMember = await fetch(api + "/weeks", {
    method: "POST",
    body: form,
    headers: { Authorization: "Bearer " + a.token },
  });
  expect(asMember.status).toBe(403);
  const signedOut = await fetch(api + "/weeks", { method: "POST", body: form });
  expect(signedOut.status).toBe(401);
  const direct = await a.client.from("weeks").insert({
    number: 99001,
    title: "Practice not allowed",
    opens_at: new Date().toISOString(),
    recipe: {},
    video: {},
    post: {},
  });
  expect(direct.error).not.toBeNull();
  const upload = await a.client.storage
    .from("week-photos")
    .upload(
      crypto.randomUUID() + "/recipe",
      new Uint8Array([0xff, 0xd8, 0xff]),
      {
        contentType: "image/jpeg",
      },
    );
  expect(upload.error).not.toBeNull();
});
test("the whole form works with a keyboard alone, with a clear focus ring at every stop", async ({
  page,
}, testInfo) => {
  test.skip(
    !["desktop", "mobile"].includes(testInfo.project.name),
    "Checked at phone and desktop size.",
  );
  const founder = await practiceFounder();
  try {
    await signIn(page, founder.login);
    await page.goto("/founder-area/add-week");
    await page
      .getByRole("group", { name: "The recipe" })
      .getByLabel("Title", { exact: true })
      .focus();
    const stops: { name: string; ring: boolean }[] = [];
    for (let i = 0; i < 40; i += 1) {
      const stop = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement;
        const ring = (x: Element) => {
          const s = getComputedStyle(x);
          return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 3;
        };
        const label = e.closest("label");
        return {
          name: e.id || e.textContent?.trim().slice(0, 30) || e.tagName,
          ring: ring(e) || (!!label && ring(label)),
        };
      });
      stops.push(stop);
      if (stop.name.startsWith("Save and schedule")) break;
      await page.keyboard.press("Tab");
    }
    expect(stops.at(-1)?.name).toMatch(/^Save and schedule/);
    expect(stops.filter((s) => !s.ring)).toEqual([]);
  } finally {
    await founder.remove();
  }
});
