import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

test("joining is closed while the app goes live", async ({ page, request }) => {
  await page.goto("/");
  await expect(
    page.getByText("Joining is closed. Founding places open after our checks."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: /create an account|join chilli community/i,
    }),
  ).toHaveCount(0);

  const config = await request.get("/api/config");
  const { url, publishableKey, joining } = await config.json();
  expect(joining).toBe("closed");
  const email = `joining-${randomUUID()}@example.test`;
  const headers = { apikey: publishableKey };
  const response = await request.post(url + "/auth/v1/signup", {
    headers,
    data: { email, password: randomUUID() },
  });
  expect(response.status()).toBe(422);
  expect((await response.json()).error_code).toBe("signup_disabled");

  const link = await request.post(url + "/auth/v1/otp", {
    headers,
    data: { email, create_user: true },
  });
  expect(link.ok()).toBe(false);
});
