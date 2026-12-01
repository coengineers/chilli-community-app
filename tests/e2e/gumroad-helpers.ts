// Practice Gumroad messages for the Members and publishing checks (Epic 3).
// Built from Gumroad's documented sale notification (https://gumroad.com/ping, read 24 September 2026):
// an x-www-form-urlencoded POST, true and false sent as words. Practice buyers only, never a real sale.
import { randomBytes } from "node:crypto";
import { expect, type APIRequestContext } from "@playwright/test";
import { admin, anon, api, type Login } from "./challenge-helpers";
export type Fields = Record<string, string>;
/** A practice founder, on the founder list by email, removed afterwards. */
export async function practiceFounder() {
  const db = admin();
  const login = {
    email: "practice-founder-" + Date.now() + "@example.test",
    password: randomBytes(24).toString("base64url"),
  };
  const created = await db.auth.admin.createUser({
    ...login,
    email_confirm: true,
  });
  const id = created.data.user!.id;
  await db.from("profiles").upsert({ id, display_name: "Practice Priya" });
  await db.from("founders").insert({ email: login.email });
  return {
    login,
    id,
    remove: async () => {
      await db.from("founders").delete().eq("email", login.email);
      await db.auth.admin.deleteUser(id);
    },
  };
}
/** Connects a practice product as the founder, and returns the private part of the address. */
export async function connectPractice(founder: Login, product: string) {
  const client = anon();
  await client.auth.signInWithPassword(founder);
  const { data, error } = await client.rpc("connect_gumroad", {
    p_product: product,
  });
  if (error || typeof data !== "string") throw Error("Cannot connect.");
  return data;
}
/** A practice sale in Gumroad's documented format. */
export function practiceSale(
  product: string,
  email: string,
  extra: Fields = {},
) {
  const sale = "practice-sale-" + randomBytes(6).toString("hex");
  return {
    seller_id: "practice-seller",
    product_id: product,
    product_name: "Windowsill to Plate: founding membership (Practice)",
    permalink: "windowsill-to-plate",
    product_permalink: "https://practice.gumroad.com/l/windowsill-to-plate",
    short_product_id: "practice",
    email,
    price: "800",
    gumroad_fee: "0",
    currency: "gbp",
    quantity: "1",
    discover_fee_charged: "false",
    can_contact: "true",
    referrer: "direct",
    "card[visual]": "",
    "card[type]": "",
    order_number: String(Date.now()),
    sale_id: sale,
    sale_timestamp: new Date().toISOString(),
    full_name: "Practice Buyer",
    subscription_id: "practice-membership-" + sale,
    recurrence: "monthly",
    test: "true",
    is_gift_receiver_purchase: "false",
    refunded: "false",
    resource_name: "sale",
    disputed: "false",
    dispute_won: "false",
    ...extra,
  } satisfies Fields;
}
/** Sends a practice message to the app's notification address, as Gumroad does. */
export async function sendToApp(privatePart: string, fields: Fields) {
  const response = await fetch(api + "/gumroad/" + privatePart, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });
  return response.status;
}
/** The membership rows for these practice emails, straight from storage. */
export async function membershipsFor(...emails: string[]) {
  const { data } = await admin()
    .from("memberships")
    .select("email, ends_at, ended_reason")
    .in("email", emails);
  return data ?? [];
}
/** Removes practice memberships and their handled messages. */
export async function removeMemberships(...emails: string[]) {
  await admin().from("memberships").delete().in("email", emails);
  await admin().from("gumroad_notifications").delete().in("email", emails);
}
/** The sign-in link in the practice inbox for this email. */
export async function linkFor(request: APIRequestContext, email: string) {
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
/** Removes the practice account a sign-in link made for this email. */
export async function removeAccount(email: string) {
  const users = await admin().auth.admin.listUsers({ perPage: 1000 });
  const made = users.data.users.find((u) => u.email === email);
  if (made) await admin().auth.admin.deleteUser(made.id);
}
