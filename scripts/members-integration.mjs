// Real storage checks for Members and publishing (Epic 3), against the local database only.
// Practice founders, buyers and products; messages in Gumroad's documented format.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const status = JSON.parse(
  execFileSync("supabase", ["status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }),
);
assert.equal(new URL(status.API_URL).hostname, "127.0.0.1");
const client = () =>
  createClient(status.API_URL, status.ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const base = "http://127.0.0.1:21924";
const stamp = Date.now();
const people = [];
async function person(name, { founder = false, email: given } = {}) {
  const email = given ?? "practice-" + name + "-" + stamp + "@example.test";
  const password = randomBytes(24).toString("base64url");
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  assert.equal(created.error, null);
  people.push(created.data.user.id);
  if (founder) await admin.from("founders").insert({ email });
  const c = client();
  assert.equal(
    (await c.auth.signInWithPassword({ email, password })).error,
    null,
  );
  return { email, id: created.data.user.id, c };
}
const product = "practice-product-" + stamp;
const buyer = "practice-buyer-" + stamp + "@example.test";
function sale(email, extra = {}) {
  return {
    seller_id: "practice-seller",
    product_id: product,
    short_product_id: "practice",
    product_name: "Windowsill to Plate (Practice)",
    email,
    sale_id: "practice-sale-" + randomBytes(6).toString("hex"),
    sale_timestamp: new Date().toISOString(),
    subscription_id: "practice-membership-" + randomBytes(4).toString("hex"),
    recurrence: "monthly",
    price: "800",
    test: "true",
    refunded: "false",
    resource_name: "sale",
    ...extra,
  };
}
const send = (key, fields) =>
  fetch(base + "/api/gumroad/" + key, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  }).then((r) => r.status);
const rows = async (email) =>
  (await admin.from("memberships").select("*").eq("email", email)).data;
try {
  const founder = await person("founder", { founder: true });
  const someone = await person("no-membership");
  // Only the founder makes the notification address; nobody else, signed in without a membership or signed out.
  assert.ok(
    (await someone.c.rpc("connect_gumroad", { p_product: product })).error,
  );
  assert.ok(
    (await client().rpc("connect_gumroad", { p_product: product })).error,
  );
  const made = await founder.c.rpc("connect_gumroad", { p_product: product });
  assert.equal(made.error, null);
  const key = made.data;
  assert.match(key, /^[0-9a-f]{64}$/);
  // The private part is never kept: only its fingerprint, which nobody reads through the app.
  const kept = await admin.from("gumroad_connection").select("*").single();
  assert.equal(
    kept.data.key_hash,
    "\\x" + createHash("sha256").update(key).digest("hex"),
  );
  assert.ok(!JSON.stringify(kept.data).includes(key));
  for (const who of [client(), someone.c, founder.c]) {
    for (const table of [
      "gumroad_connection",
      "gumroad_notifications",
      "memberships",
      "founders",
    ]) {
      const read = await who.from(table).select("*");
      assert.ok(
        read.error || read.data.length === 0,
        table + " is not readable",
      );
    }
    assert.ok(
      (await who.from("memberships").insert({ email: "x@example.test" })).error,
    );
  }
  // A genuine practice sale lets the buyer in, once; the same sale again changes nothing.
  const first = sale(buyer);
  assert.equal(await send(key, first), 200);
  assert.equal(await send(key, first), 200);
  assert.equal((await rows(buyer)).length, 1);
  assert.equal(
    (
      await admin
        .from("gumroad_notifications")
        .select("key")
        .eq("sale_id", first.sale_id)
    ).data.length,
    1,
  );
  // Not Chilli's: a wrong private part, another product, a malformed address, or no email.
  const stranger = "practice-stranger-" + stamp + "@example.test";
  assert.equal(
    await send(randomBytes(32).toString("hex"), sale(stranger)),
    404,
  );
  assert.equal(
    await send(
      key,
      sale(stranger, {
        product_id: "another-product",
        short_product_id: "another",
      }),
    ),
    404,
  );
  assert.equal(await send("not-a-private-part", sale(stranger)), 404);
  assert.equal(await send(key, sale("", {})), 404);
  assert.equal(await send(key, {}), 404);
  assert.deepEqual(await rows(stranger), []);
  // Straight to the store with the public key, as anyone could: the same checks apply.
  assert.equal(
    (
      await client().rpc("gumroad_notification", {
        p_key: randomBytes(32).toString("hex"),
        p_fields: sale(stranger),
      })
    ).data,
    "refused",
  );
  assert.deepEqual(await rows(stranger), []);
  // The buyer, signed in with that email, is a member; someone else is not.
  const paid = await person("buyer", { email: buyer });
  assert.deepEqual((await paid.c.rpc("my_access").single()).data, {
    member: true,
    founder: false,
  });
  assert.deepEqual((await someone.c.rpc("my_access").single()).data, {
    member: false,
    founder: false,
  });
  assert.deepEqual((await founder.c.rpc("my_access").single()).data, {
    member: true,
    founder: true,
  });
  assert.ok((await paid.c.from("weeks").select("id")).data.length >= 2);
  assert.deepEqual((await someone.c.from("weeks").select("id")).data, []);
  // A new address stops the old one working.
  const newer = (await founder.c.rpc("connect_gumroad", { p_product: product }))
    .data;
  const late = "practice-late-" + stamp + "@example.test";
  assert.equal(await send(key, sale(late)), 404);
  assert.deepEqual(await rows(late), []);
  assert.equal(await send(newer, sale(late)), 200);
  assert.equal((await rows(late)).length, 1);
  await admin.from("memberships").delete().eq("email", late);
  // Step 3: a refund ends access at once, and counts once.
  const refund = { ...first, resource_name: "refund", refunded: "true" };
  assert.equal(await send(key, refund), 404, "the old address is refused");
  const current = newer;
  assert.equal(await send(current, refund), 200);
  assert.equal(await send(current, refund), 200);
  let row = (await rows(buyer))[0];
  assert.equal(row.ended_reason, "refunded");
  assert.ok(Date.parse(row.ends_at) <= Date.now());
  assert.deepEqual((await paid.c.rpc("my_access").single()).data, {
    member: false,
    founder: false,
  });
  assert.deepEqual((await paid.c.from("weeks").select("id")).data, []);
  // The same sale arriving again after its refund changes nothing.
  assert.equal(await send(current, first), 200);
  assert.equal((await rows(buyer))[0].ended_reason, "refunded");
  // A refund that arrives before its sale: the sale never lets anyone in.
  const early = "practice-early-" + stamp + "@example.test";
  const earlySale = sale(early);
  assert.equal(
    await send(current, {
      ...earlySale,
      resource_name: "refund",
      refunded: "true",
    }),
    200,
  );
  assert.equal(await send(current, earlySale), 200);
  row = (await rows(early))[0];
  assert.equal(row.ended_reason, "refunded");
  assert.ok(Date.parse(row.ends_at) <= Date.now());
  // A cancellation ends access at the end of the month paid for (Gumroad's cancelled_at).
  const leaver = "practice-leaver-" + stamp + "@example.test";
  const leaverSale = sale(leaver);
  assert.equal(await send(current, leaverSale), 200);
  const monthEnd = new Date(Date.now() + 20 * 864e5).toISOString();
  const cancellation = {
    resource_name: "cancellation",
    subscription_id: leaverSale.subscription_id,
    product_id: product,
    product_name: "Windowsill to Plate (Practice)",
    user_id: "practice-user",
    user_email: leaver,
    purchase_ids: leaverSale.sale_id,
    created_at: leaverSale.sale_timestamp,
    charge_occurrence_count: "1",
    recurrence: "monthly",
    cancelled: "true",
    cancelled_at: monthEnd,
    cancelled_by_buyer: "true",
  };
  assert.equal(await send(current, cancellation), 200);
  assert.equal(await send(current, cancellation), 200);
  row = (await rows(leaver))[0];
  assert.equal(row.ended_reason, "cancelled");
  assert.equal(Date.parse(row.ends_at), Date.parse(monthEnd));
  const leaverPerson = await person("leaver", { email: leaver });
  assert.deepEqual((await leaverPerson.c.rpc("my_access").single()).data, {
    member: true,
    founder: false,
  });
  // It restarts: active again. Then it ends (Gumroad's subscription_ended, now): access ends.
  assert.equal(
    await send(current, {
      ...cancellation,
      resource_name: "subscription_restarted",
      restarted_at: new Date().toISOString(),
    }),
    200,
  );
  assert.equal((await rows(leaver))[0].ends_at, null);
  const ended = new Date(Date.now() - 1000).toISOString();
  assert.equal(
    await send(current, {
      ...cancellation,
      resource_name: "subscription_ended",
      ended_at: ended,
      ended_reason: "failed_payment",
    }),
    200,
  );
  row = (await rows(leaver))[0];
  assert.equal(row.ended_reason, "failed_payment");
  assert.deepEqual((await leaverPerson.c.rpc("my_access").single()).data, {
    member: false,
    founder: false,
  });
  // A cancellation for a membership on another product, or with a time Gumroad would never send: refused.
  assert.equal(
    await send(current, { ...cancellation, product_id: "another-product" }),
    404,
  );
  assert.equal(
    await send(current, { ...cancellation, cancelled_at: "not a time" }),
    404,
  );
  console.log(
    "PASS: only the founder connects Gumroad; the private part is never kept; nothing Gumroad-related is readable; a practice sale lets the buyer in once; wrong address, another product, malformed or empty messages change nothing; a checked email is a member; a new address stops the old one; a refund ends access at once and counts once, even before its sale; a cancellation lasts to the end of the paid month; a restart and an end follow Gumroad.",
  );
} finally {
  await admin
    .from("memberships")
    .delete()
    .like("email", "%-" + stamp + "@example.test");
  await admin
    .from("gumroad_notifications")
    .delete()
    .like("email", "%-" + stamp + "@example.test");
  await admin
    .from("founders")
    .delete()
    .like("email", "%-" + stamp + "@example.test");
  for (const id of people) await admin.auth.admin.deleteUser(id);
}
