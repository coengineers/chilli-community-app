// When things go wrong in Priya's area (Epic 3). Practice founder and practice content only.
import { test, expect } from "@playwright/test";
import { admin, signIn, testPhoto } from "./challenge-helpers";
import { practiceFounder } from "./gumroad-helpers";
test("Priya's area says clearly when the weeks, the members list or the address cannot load or be made", async ({
  page,
}) => {
  const founder = await practiceFounder();
  try {
    await signIn(page, founder.login);
    let broken = true;
    await page.route("**/api/trpc/**", (route) =>
      broken &&
      /founderWeeks|founderMembers|gumroad|connectGumroad/.test(
        route.request().url(),
      )
        ? route.abort("internetdisconnected")
        : route.continue(),
    );
    await page.goto("/founder-area");
    await expect(page.getByRole("alert")).toContainText(
      "We can’t load the weeks right now.",
      { timeout: 15000 },
    );
    await expect(page.getByText("Nothing you ticked is lost.")).toHaveCount(0);
    broken = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(
      page
        .getByRole("region", { name: "Every week" })
        .getByText("Simple chilli oil"),
    ).toBeVisible();
    broken = true;
    await page.goto("/founder-area/members");
    await expect(page.getByRole("alert").first()).toContainText(
      "We can’t load the members list right now.",
      { timeout: 15000 },
    );
    broken = false;
    await page.getByRole("button", { name: "Try again" }).first().click();
    await expect(
      page.getByRole("heading", { name: "The members list" }),
    ).toBeVisible();
    await page.reload();
    await page
      .getByRole("button", {
        name: /Make a new address|Make the notification address/,
      })
      .first()
      .waitFor();
    if (
      await page.getByRole("button", { name: "Make a new address" }).isVisible()
    )
      await page.getByRole("button", { name: "Make a new address" }).click();
    await page
      .getByLabel("Your Gumroad product’s ID")
      .fill("practice-product-broken");
    broken = true;
    await page
      .getByRole("button", { name: "Make the notification address" })
      .click();
    await expect(page.getByRole("alert")).toContainText(
      "The address wasn’t made. Check your connection and try again.",
    );
    await expect(page.getByLabel("Your Gumroad product’s ID")).toHaveValue(
      "practice-product-broken",
    );
  } finally {
    await founder.remove();
  }
});
test("a week is saved once even if Save is pressed twice, and a sign-in that has run out says so", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Once is enough for these two.",
  );
  const founder = await practiceFounder();
  const title = "Practice twice " + Date.now();
  const db = admin();
  try {
    await signIn(page, founder.login);
    await page.goto("/founder-area/add-week");
    const g = (name: string) => page.getByRole("group", { name });
    await g("The recipe").getByLabel("Title", { exact: true }).fill(title);
    await page.getByLabel("A short line under the title").fill("Practice.");
    await page
      .getByLabel("The photo", { exact: true })
      .setInputFiles(testPhoto);
    await expect(
      page.getByRole("img", { name: "The recipe photo you chose" }),
    ).toBeVisible();
    await page
      .getByLabel("What the photo shows")
      .fill("A practice test photo.");
    await page.getByLabel("Time", { exact: true }).fill("5 minutes");
    await page.getByLabel("Makes", { exact: true }).fill("1");
    await page.getByLabel("Ingredients").fill("Practice");
    await page.getByLabel("Method").fill("Practice");
    await g("The video")
      .getByLabel("Title", { exact: true })
      .fill("Practice video");
    await page.getByLabel("How long it is").fill("30 seconds");
    await page
      .getByLabel("The video’s address")
      .fill("/weeks/practice-video.mp4");
    await page
      .getByLabel("Captions file")
      .setInputFiles("apps/web/public/weeks/practice-video.vtt");
    await g("The challenge post")
      .getByLabel("Title", { exact: true })
      .fill("Practice post");
    await page.getByLabel("The week’s job").fill("Practice job.");
    const opens = await page.evaluate(() => {
      const d = new Date(Date.now() + 3 * 3600000);
      const p = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
    });
    await page.getByLabel("Opens on").fill(opens);
    // The sign-in has run out: nothing is saved, and it says so.
    await page.route("**/api/weeks", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: '{"error":"Your session has ended. Please sign in again."}',
      }),
    );
    await page.getByRole("button", { name: "Save and schedule" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Your session has ended. Please sign in again.",
    );
    await page.unroute("**/api/weeks");
    // Pressed twice: one week.
    const save = page.getByRole("button", { name: "Save and schedule" });
    await save.dblclick();
    await expect(
      page.getByRole("heading", { name: "Priya’s area", level: 1 }),
    ).toBeVisible();
    const { data } = await db
      .from("weeks")
      .select("id")
      .eq("recipe->>title", title);
    expect(data).toHaveLength(1);
  } finally {
    const { data } = await db
      .from("weeks")
      .select("id")
      .eq("recipe->>title", title);
    for (const week of data ?? []) {
      await db.storage.from("week-photos").remove([week.id + "/recipe"]);
      await db.from("weeks").delete().eq("id", week.id);
    }
    await founder.remove();
  }
});
