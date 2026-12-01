import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

test("a new account can join and see the membership price", async ({
  page,
  request,
}) => {
  const config = await request.get("/api/config");
  expect((await config.json()).joining).toBe("open");

  await page.goto("/");
  await page.getByRole("button", { name: "Join Chilli Community" }).click();
  await page
    .getByLabel("Email address")
    .fill(`joining-${randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();

  await expect(page).toHaveURL(/\/membership$/);
  await expect(
    page.getByRole("heading", { name: "Founding price" }),
  ).toBeVisible();
  await expect(
    page.getByText("£8 a month. Up to 20 founding places."),
  ).toBeVisible();
});
