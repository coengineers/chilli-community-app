// Priya's area (Epic 3): for the founder only. Practice founder, members and content only.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  api,
  noSidewaysScroll,
  practicePerson,
  session,
  signIn,
} from "./challenge-helpers";
import {
  connectPractice,
  practiceFounder,
  practiceSale,
  removeMemberships,
  sendToApp,
} from "./gumroad-helpers";
async function openArea(page: import("@playwright/test").Page, name: string) {
  const menu = page.getByRole("button", { name: "Open navigation" });
  if (await menu.isVisible()) {
    await menu.click();
    await page.getByRole("dialog").getByRole("link", { name }).click();
  } else
    await page
      .getByRole("complementary", { name: "Workspace" })
      .getByRole("link", { name })
      .click();
}
test("the founder opens Priya's area, sees every week and the members list, with one member per sale", async ({
  page,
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
    await signIn(page, founder.login);
    await openArea(page, "Priya’s area");
    await expect(
      page.getByRole("heading", { name: "Priya’s area", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText("Only you can see this. Members never can."),
    ).toBeVisible();
    const weeks = page.getByRole("region", { name: "Every week" });
    await expect(weeks.getByText("Simple chilli oil")).toBeVisible();
    await expect(weeks.getByText("This week", { exact: true })).toBeVisible();
    await noSidewaysScroll(page);
    await page.getByRole("link", { name: "Members" }).click();
    await expect(
      page.getByRole("heading", { name: "Members", level: 1 }),
    ).toBeVisible();
    const list = page.getByRole("region", { name: "The members list" });
    await expect(list.getByText(buyer, { exact: true })).toHaveCount(1);
    await expect(
      list.getByRole("listitem").filter({ hasText: buyer }),
    ).toContainText("Active");
    await expect(
      list.getByRole("listitem").filter({ hasText: buyer }),
    ).toContainText("Gumroad (a test sale)");
    await expect(
      page.getByText("Connected to your product " + product, { exact: false }),
    ).toBeVisible();
    await noSidewaysScroll(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  } finally {
    await removeMemberships(buyer);
    await founder.remove();
  }
});
test("Priya's area is not for members: the page, the navigation and the app all refuse", async ({
  page,
}) => {
  const member = await practicePerson("Practice Ana Area");
  try {
    await signIn(page, member.login);
    await expect(page.getByRole("link", { name: "Priya’s area" })).toHaveCount(
      0,
    );
    for (const path of ["/founder-area", "/founder-area/members"]) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: "Priya’s area is not for members." }),
      ).toBeVisible();
      await expect(page.getByText("Every week")).toHaveCount(0);
      await expect(page.getByText("The members list")).toHaveCount(0);
    }
    const { token } = await session(member.login);
    for (const path of ["founderWeeks", "founderMembers", "gumroad"]) {
      const response = await fetch(api + "/trpc/" + path, {
        headers: { Authorization: "Bearer " + token },
      });
      expect(response.status).toBe(403);
      const signedOut = await fetch(api + "/trpc/" + path);
      expect(signedOut.status).toBe(401);
    }
    const connect = await fetch(api + "/trpc/connectGumroad", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ product: "someone-elses-product" }),
    });
    expect(connect.status).toBe(403);
  } finally {
    await member.remove();
  }
});
test("the founder makes the notification address: shown once, and a new one stops the old one", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop" && testInfo.project.name !== "mobile",
    "The address screen is checked at desktop and phone size.",
  );
  const founder = await practiceFounder();
  const product =
    "practice-product-" + testInfo.project.name + "-" + Date.now();
  const first = "practice-first-" + Date.now() + "@example.test";
  const second = "practice-second-" + Date.now() + "@example.test";
  try {
    const old = await connectPractice(founder.login, "practice-old-product");
    await signIn(page, founder.login);
    await page.goto("/founder-area/members");
    await page.getByRole("button", { name: "Make a new address" }).click();
    await page.getByLabel("Your Gumroad product’s ID").fill(product);
    await page
      .getByRole("button", { name: "Make the notification address" })
      .click();
    const address = page.getByLabel("Notification address");
    await expect(address).toHaveValue(/\/api\/gumroad\/[0-9a-f]{64}$/);
    await expect(page.getByText("It is shown only once.")).toBeVisible();
    await expect(
      page.getByText("Paste this address into Ping, and save."),
    ).toBeVisible();
    await noSidewaysScroll(page);
    const key = (await address.inputValue()).split("/").pop()!;
    expect(
      await sendToApp(old, practiceSale("practice-old-product", first)),
    ).toBe(404);
    expect(await sendToApp(key, practiceSale(product, second))).toBe(200);
    await page.reload();
    await expect(page.getByLabel("Notification address")).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "The members list" }).getByText(second),
    ).toBeVisible();
  } finally {
    await removeMemberships(first, second);
    await founder.remove();
  }
});
test("the members list says when a cancelled membership's access ends, to the minute", async ({
  page,
}, testInfo) => {
  test.skip(
    !["desktop", "mobile"].includes(testInfo.project.name),
    "Checked at phone and desktop size.",
  );
  const founder = await practiceFounder();
  const product =
    "practice-product-" + testInfo.project.name + "-" + Date.now();
  const leaver =
    "practice-leaver-" +
    testInfo.project.name +
    "-" +
    Date.now() +
    "@example.test";
  try {
    const key = await connectPractice(founder.login, product);
    const sale = practiceSale(product, leaver);
    expect(await sendToApp(key, sale)).toBe(200);
    const monthEnd = new Date(Date.now() + 40 * 864e5);
    monthEnd.setUTCHours(18, 30, 0, 0);
    expect(
      await sendToApp(key, {
        resource_name: "cancellation",
        subscription_id: sale.subscription_id,
        product_id: product,
        user_email: leaver,
        cancelled: "true",
        cancelled_at: monthEnd.toISOString(),
      }),
    ).toBe(200);
    await signIn(page, founder.login);
    await page.goto("/founder-area/members");
    const words = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "Europe/London",
    })
      .format(monthEnd)
      .replace(" at ", ", ");
    await expect(
      page
        .getByRole("region", { name: "The members list" })
        .getByRole("listitem")
        .filter({ hasText: leaver }),
    ).toContainText("Access ends " + words);
  } finally {
    await removeMemberships(leaver);
    await founder.remove();
  }
});
