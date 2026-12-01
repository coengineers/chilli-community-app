import { test, expect } from "@playwright/test";
// Hardening, week 20: before the app has its database, a visitor is told it is not open yet,
// not that their connection failed. A real connection failure still offers another try.
test("before it has its database, the app says it is not open yet", async ({
  page,
}) => {
  await page.route("**/api/config", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        state: "not-open-yet",
        error: "Chilli is not open yet.",
      }),
    }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Chilli isn’t open yet." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Read about Chilli" }),
  ).toHaveAttribute("href", "https://chilli.example.test");
  await expect(page.getByText("We cannot connect right now.")).toHaveCount(0);
});
test("when the connection really fails, the app offers another try", async ({
  page,
}) => {
  await page.route("**/api/config", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "We cannot complete this right now." }),
    }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "We cannot connect right now." }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});
