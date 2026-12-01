import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { capture } from "./evidence";
test("learner signs in, changes their name, keeps a private file and signs out", async ({
  page,
}, testInfo) => {
  const fixture = JSON.parse(await readFile(".local/reviewer.json", "utf8"));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await capture(page, testInfo, "01-sign-in");
  await page.getByLabel("Email address").fill(fixture.email);
  await page.getByLabel("Password", { exact: true }).fill(fixture.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "This week’s recipe, video and job, in one place.",
    }),
  ).toBeVisible();
  await page.screenshot({
    path: ".local/" + testInfo.project.name + "-overview.png",
    fullPage: true,
  });
  await capture(page, testInfo, "02-overview");
  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(
      page.getByRole("dialog", { name: "Workspace navigation" }),
    ).toBeVisible();
    await capture(page, testInfo, "12-mobile-navigation");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Open navigation" }),
    ).toBeFocused();
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: "My recipe ideas" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Recipes to try with your chillies." }),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.goto("/");
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("link", { name: "Add your name" }).click();
  await page.getByLabel("Your name").fill("Alex Example");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Your details have been saved",
  );
  await capture(page, testInfo, "03-profile-saved");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.reload();
  await expect(page.getByLabel("Your name")).toHaveValue("Alex Example");
  await page.goto("/files");
  await expect(
    page.getByRole("heading", { name: "Recipes to try with your chillies." }),
  ).toBeVisible();
  const name = "practice-" + testInfo.project.name + "-" + Date.now() + ".txt";
  const title = name
    .replace(/\.txt$/, "")
    .replace(/-/g, " ")
    .replace(/^p/, "P");
  await capture(page, testInfo, "04-files-empty");
  await page.getByLabel("Add a recipe idea").setInputFiles({
    name,
    mimeType: "text/plain",
    buffer: Buffer.from("Synthetic practice file. No business evidence."),
  });
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await capture(page, testInfo, "05-file-uploaded");
  const downloadEvent = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download " + title, exact: true })
    .click();
  expect((await downloadEvent).suggestedFilename()).toBe(name);
  await page
    .getByRole("button", { name: "Remove " + title, exact: true })
    .click();
  await capture(page, testInfo, "06-remove-confirmation");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Keep it", exact: true }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Keep it", exact: true }).click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Remove " + title, exact: true })
    .click();
  await page.getByRole("button", { name: "Remove idea", exact: true }).click();
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const width = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(width.content).toBeLessThanOrEqual(width.viewport);
  await page.goto("/guide");
  await expect(
    page.getByRole("heading", { name: "How Chilli works." }),
  ).toBeVisible();
  await capture(page, testInfo, "07-getting-started");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  await page.goto("/account");
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
});
test("invalid login stays private and keyboard focus is visible", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Email address").fill("nobody@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("wrong-password-example");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "We could not sign you in",
  );
  await page.keyboard.press("Tab");
  const outline = await page.evaluate(
    () => getComputedStyle(document.activeElement!).outlineStyle,
  );
  expect(outline).not.toBe("none");
});
test("every page a member meets speaks to a Chilli member, not to someone building an app", async ({
  page,
}) => {
  // Found by the user test pack (week 18, issue U1): the base app's own words were still showing.
  const baseAppWords =
    /business app|your business|business plan|product brief|during Ship|with Claude|tell Claude|your workspace|starting point|course support|Base app/i;
  await page.goto("/");
  expect(
    (await page.locator("body").innerText()).match(baseAppWords),
  ).toBeNull();
  const fixture = JSON.parse(await readFile(".local/reviewer.json", "utf8"));
  await page.getByLabel("Email address").fill(fixture.email);
  await page.getByLabel("Password", { exact: true }).fill(fixture.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "This week’s recipe, video and job, in one place.",
    }),
  ).toBeVisible();
  for (const path of ["/", "/guide", "/account", "/files", "/no-such-page"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    const text = await page.locator("body").innerText();
    expect(text.match(baseAppWords), path).toBeNull();
  }
  await page.goto("/guide");
  await expect(
    page.getByRole("heading", { name: "How Chilli works." }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
