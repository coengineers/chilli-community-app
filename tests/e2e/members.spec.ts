// Members and publishing (Epic 3). Local practice people and practice content only.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { later } from "../../apps/web/src/features/weeks/later";
import { execFileSync } from "node:child_process";
import {
  api,
  noSidewaysScroll,
  practicePerson,
  session,
  signIn,
} from "./challenge-helpers";
import {
  connectPractice,
  linkFor,
  membershipsFor,
  practiceFounder,
  practiceSale,
  removeAccount,
  removeMemberships,
  sendToApp,
} from "./gumroad-helpers";
const notActive = "Your Chilli membership isn’t active yet.";
test("someone signed in without a membership sees the not-active page and none of the week", async ({
  page,
}) => {
  const person = await practicePerson("Practice No Membership", false);
  try {
    await signIn(page, person.login);
    for (const path of [
      "/",
      "/this-week",
      // Past weeks and the pages from the start wait (not in version 1): their addresses are not found.
      ...(later.pastWeeks ? ["/past-weeks", "/weeks/1", "/weeks/0"] : []),
      ...(later.startPages ? ["/yours/rescue-card"] : []),
    ]) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: notActive }),
      ).toBeVisible();
      await expect(page.getByText("Simple chilli oil")).toHaveCount(0);
      await expect(page.getByText("Show your windowsill")).toHaveCount(0);
      await expect(page.locator("video")).toHaveCount(0);
    }
    await expect(
      page.getByText(
        "Priya will tell you the date and send you the link to join.",
      ),
    ).toBeVisible();
    await noSidewaysScroll(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    // Asking the app directly: refused, with nothing of the week.
    const { token } = await session(person.login);
    for (const path of ["thisWeek", "pastWeeks", "startPages"]) {
      const response = await fetch(api + "/trpc/" + path, {
        headers: { Authorization: "Bearer " + token },
      });
      expect(response.status).toBe(403);
      expect(await response.text()).not.toContain("chilli oil");
    }
    const access = await fetch(api + "/trpc/access", {
      headers: { Authorization: "Bearer " + token },
    });
    expect(
      ((await access.json()) as { result: { data: unknown } }).result.data,
    ).toEqual({
      member: false,
      founder: false,
    });
    // The page's own Sign out returns to the sign-in page.
    await page
      .getByRole("button", { name: "Sign out and use another email" })
      .click();
    await expect(page.getByLabel("Email address")).toBeVisible();
  } finally {
    await person.remove();
  }
});
test("a member still reaches every page of the week", async ({ page }) => {
  await signIn(page);
  for (const [path, text] of [
    ["/this-week", "Simple chilli oil"],
    ...(later.pastWeeks ? [["/past-weeks", "Test week"]] : []),
    ...(later.startPages ? [["/yours/rescue-card", "rescue card"]] : []),
  ]) {
    await page.goto(path);
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: notActive })).toHaveCount(0);
  }
});
test("Gumroad's sale notification: storage and the app's address", async ({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Storage rules are independent of the browser.",
  );
  execFileSync(process.execPath, ["scripts/members-integration.mjs"], {
    stdio: "pipe",
  });
});
test("a practice Gumroad sale lets the buyer sign in with an email link, straight to This week", async ({
  page,
  request,
}, testInfo) => {
  const founder = await practiceFounder();
  const product =
    "practice-product-" + testInfo.project.name + "-" + Date.now();
  const buyer =
    "practice-buyer-" +
    testInfo.project.name +
    "-" +
    Date.now() +
    "@example.test";
  try {
    const key = await connectPractice(founder.login, product);
    const sale = practiceSale(product, buyer);
    expect(await sendToApp(key, sale)).toBe(200);
    expect(await sendToApp(key, sale)).toBe(200);
    expect(await membershipsFor(buyer)).toHaveLength(1);
    await page.goto("/");
    await page
      .getByRole("button", { name: "Email me a sign-in link instead" })
      .click();
    await page.getByLabel("Email address").fill(buyer);
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByRole("status")).toContainText(
      "A sign-in link is on its way to that email.",
    );
    await page.goto(await linkFor(request, buyer));
    await expect(page).toHaveURL(/\/this-week#?$/);
    await expect(
      page.getByRole("heading", { name: "Simple chilli oil", exact: true }),
    ).toBeVisible();
    await expect(page.locator("video")).toBeVisible();
    await noSidewaysScroll(page);
  } finally {
    await removeMemberships(buyer);
    await removeAccount(buyer);
    await founder.remove();
  }
});
test("a message that is not Chilli's lets nobody in", async ({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "The app's address answers the same whatever the browser.",
  );
  const founder = await practiceFounder();
  const product = "practice-product-" + Date.now();
  const stranger = "practice-stranger-" + Date.now() + "@example.test";
  try {
    const key = await connectPractice(founder.login, product);
    const wrongPart = key.replace(/.$/, (c) => (c === "0" ? "1" : "0"));
    expect(await sendToApp(wrongPart, practiceSale(product, stranger))).toBe(
      404,
    );
    expect(
      await sendToApp(
        key,
        practiceSale("another-product", stranger, {
          short_product_id: "another",
        }),
      ),
    ).toBe(404);
    expect(await membershipsFor(stranger)).toEqual([]);
  } finally {
    await removeMemberships(stranger);
    await founder.remove();
  }
});
test("a practice refund ends access: the member reloads and sees the not-active page", async ({
  page,
}, testInfo) => {
  const founder = await practiceFounder();
  const person = await practicePerson(
    "Practice Cara " + testInfo.project.name,
    false,
  );
  const product = "practice-product-" + Date.now();
  try {
    const key = await connectPractice(founder.login, product);
    const sale = practiceSale(product, person.login.email);
    expect(await sendToApp(key, sale)).toBe(200);
    await signIn(page, person.login);
    await page.goto("/this-week");
    await expect(
      page.getByRole("heading", { name: "Simple chilli oil", exact: true }),
    ).toBeVisible();
    const refund = { ...sale, resource_name: "refund", refunded: "true" };
    expect(await sendToApp(key, refund)).toBe(200);
    expect(await sendToApp(key, refund)).toBe(200);
    await page.reload();
    await expect(page.getByRole("heading", { name: notActive })).toBeVisible();
    await expect(page.getByText("Simple chilli oil")).toHaveCount(0);
  } finally {
    await removeMemberships(person.login.email);
    await person.remove();
    await founder.remove();
  }
});
test("a cancelled membership lasts until the end of the month paid for", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "It waits for the end of the paid month to pass; once is enough.",
  );
  const founder = await practiceFounder();
  const person = await practicePerson("Practice Dev", false);
  const product = "practice-product-" + Date.now();
  try {
    const key = await connectPractice(founder.login, product);
    const sale = practiceSale(product, person.login.email);
    expect(await sendToApp(key, sale)).toBe(200);
    const monthEnd = Date.now() + 6000;
    expect(
      await sendToApp(key, {
        resource_name: "cancellation",
        subscription_id: sale.subscription_id,
        product_id: product,
        product_name: sale.product_name,
        user_email: person.login.email,
        purchase_ids: sale.sale_id,
        recurrence: "monthly",
        cancelled: "true",
        cancelled_at: new Date(monthEnd).toISOString(),
        cancelled_by_buyer: "true",
      }),
    ).toBe(200);
    await signIn(page, person.login);
    await page.goto("/this-week");
    await expect(
      page.getByRole("heading", { name: "Simple chilli oil", exact: true }),
    ).toBeVisible();
    await page.waitForTimeout(Math.max(0, monthEnd - Date.now()) + 500);
    await page.reload();
    await expect(page.getByRole("heading", { name: notActive })).toBeVisible();
  } finally {
    await removeMemberships(person.login.email);
    await person.remove();
    await founder.remove();
  }
});
