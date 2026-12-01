// Real storage checks for This week (Epic 1), against the local database only.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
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
const fixture = JSON.parse(await readFile(".local/reviewer.json", "utf8"));
const base = "http://127.0.0.1:21924";
const a = client();
const loginA = await a.auth.signInWithPassword(fixture);
assert.equal(loginA.error, null);
const tokenA = loginA.data.session.access_token;
const email = "practice-member-b-" + Date.now() + "@example.test";
const password = randomBytes(24).toString("base64url");
const created = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
});
assert.equal(created.error, null);
const bId = created.data.user.id;
const future = await admin
  .from("weeks")
  .insert({
    number: 9000 + Math.floor(Math.random() * 900),
    title: "Practice week not open yet",
    is_test: true,
    opens_at: new Date(Date.now() + 7 * 864e5).toISOString(),
    recipe: {},
    video: {},
    post: {},
  })
  .select("id")
  .single();
assert.equal(future.error, null);
try {
  const b = client();
  const loginB = await b.auth.signInWithPassword({ email, password });
  assert.equal(loginB.error, null);
  // Epic 3: signed in without a membership, B reads no weeks and no pages, in storage or the app.
  assert.deepEqual((await b.from("weeks").select("id")).data, []);
  assert.deepEqual((await b.from("start_pages").select("slug")).data, []);
  for (const path of ["thisWeek", "pastWeeks", "startPages"])
    assert.equal(
      (
        await fetch(base + "/api/trpc/" + path, {
          headers: {
            Authorization: "Bearer " + loginB.data.session.access_token,
          },
        })
      ).status,
      403,
      path + " refuses someone without a membership",
    );
  assert.ok(
    (
      await b.from("ticks").insert({
        member_id: bId,
        week_id: (
          await admin.from("weeks").select("id").eq("number", 1).single()
        ).data.id,
        thing: "recipe",
      })
    ).error,
    "no ticks without a membership",
  );
  // From here B is a practice member too, for the ticks privacy checks.
  assert.equal(
    (await admin.from("members").insert({ member_id: bId, is_practice: true }))
      .error,
    null,
  );
  // Weeks: members read open weeks only; someone signed out reads nothing.
  const open = await a.from("weeks").select("id, number, opens_at");
  assert.equal(open.error, null);
  assert.ok(open.data.length >= 2, "practice weeks are set up");
  assert.ok(open.data.every((w) => Date.parse(w.opens_at) <= Date.now()));
  assert.ok(!open.data.some((w) => w.id === future.data.id));
  const anonWeeks = await client().from("weeks").select("id");
  assert.ok(anonWeeks.error || anonWeeks.data.length === 0);
  assert.ok(
    (await a.from("weeks").update({ title: "Changed" }).eq("number", 1))
      .error ||
      (await admin.from("weeks").select("title").eq("number", 1).single()).data
        .title !== "Changed",
  );
  // Pages from the start: members read both; nobody signed out; no member edits.
  const pages = await a.from("start_pages").select("slug");
  assert.equal(pages.error, null);
  assert.ok(pages.data.length >= 2);
  const anonPages = await client().from("start_pages").select("slug");
  assert.ok(anonPages.error || anonPages.data.length === 0);
  await a
    .from("start_pages")
    .update({ title: "Changed" })
    .eq("slug", "rescue-card");
  assert.notEqual(
    (
      await admin
        .from("start_pages")
        .select("title")
        .eq("slug", "rescue-card")
        .single()
    ).data.title,
    "Changed",
  );
  assert.equal(
    (
      await fetch(
        base +
          "/api/trpc/startPage?input=" +
          encodeURIComponent('{"slug":"rescue-card"}'),
      )
    ).status,
    401,
  );
  // The app: signed out gets nothing, a member gets this week.
  const signedOut = await fetch(base + "/api/trpc/thisWeek");
  assert.equal(signedOut.status, 401);
  const thisWeek = await fetch(base + "/api/trpc/thisWeek", {
    headers: { Authorization: "Bearer " + tokenA },
  });
  assert.equal(thisWeek.status, 200);
  const body = await thisWeek.json();
  assert.ok(body.result.data.week.recipe.ingredients.length > 0);
  // Ticks: each member reaches only their own, and only on open weeks.
  const aId = loginA.data.user.id;
  const week1 = open.data.find((w) => w.number === 1);
  await a.from("ticks").delete().eq("member_id", aId);
  assert.equal(
    (
      await a
        .from("ticks")
        .insert({ member_id: aId, week_id: week1.id, thing: "recipe" })
    ).error,
    null,
  );
  const dup = await a
    .from("ticks")
    .upsert(
      { member_id: aId, week_id: week1.id, thing: "recipe" },
      { onConflict: "member_id,week_id,thing", ignoreDuplicates: true },
    );
  assert.equal(dup.error, null);
  assert.equal(
    (await a.from("ticks").select("thing").eq("week_id", week1.id)).data.length,
    1,
  );
  assert.deepEqual(
    (await b.from("ticks").select("*").eq("member_id", aId)).data,
    [],
  );
  assert.ok(
    (
      await b
        .from("ticks")
        .insert({ member_id: aId, week_id: week1.id, thing: "video" })
    ).error,
    "B cannot tick for A",
  );
  await b.from("ticks").delete().eq("member_id", aId);
  assert.equal(
    (await admin.from("ticks").select("thing").eq("member_id", aId)).data
      .length,
    1,
    "B cannot remove A's tick",
  );
  assert.ok(
    (
      await a
        .from("ticks")
        .insert({ member_id: aId, week_id: future.data.id, thing: "recipe" })
    ).error,
    "no ticks on a week that has not opened",
  );
  const anonTicks = await client().from("ticks").select("*");
  assert.ok(anonTicks.error || anonTicks.data.length === 0);
  // Through the app: B sees none of A's ticks and cannot tick for A.
  const tokenB = loginB.data.session.access_token;
  const asB = await fetch(base + "/api/trpc/thisWeek", {
    headers: { Authorization: "Bearer " + tokenB },
  });
  assert.deepEqual((await asB.json()).result.data.week.ticked, []);
  const forged = await fetch(base + "/api/trpc/tick", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + tokenB,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      weekId: week1.id,
      thing: "video",
      done: true,
      memberId: aId,
    }),
  });
  assert.equal(forged.status, 400);
  const futureTick = await fetch(base + "/api/trpc/tick", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + tokenB,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      weekId: future.data.id,
      thing: "video",
      done: true,
    }),
  });
  assert.notEqual(futureTick.status, 200);
  const futureNumber = (
    await admin.from("weeks").select("number").eq("id", future.data.id).single()
  ).data.number;
  const futureByNumber = await fetch(
    base +
      "/api/trpc/week?input=" +
      encodeURIComponent(JSON.stringify({ number: futureNumber })),
    { headers: { Authorization: "Bearer " + tokenB } },
  );
  assert.equal((await futureByNumber.json()).result.data.week, null);
  const pastAsB = await fetch(base + "/api/trpc/pastWeeks", {
    headers: { Authorization: "Bearer " + tokenB },
  });
  const past = (await pastAsB.json()).result.data;
  assert.ok(past.length >= 1 && past.every((w) => w.done === 0));
  assert.ok(!past.some((w) => w.number === futureNumber));
  const signedOutTick = await fetch(base + "/api/trpc/tick", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ weekId: week1.id, thing: "video", done: true }),
  });
  assert.equal(signedOutTick.status, 401);
  assert.equal(
    (await admin.from("ticks").select("thing").eq("member_id", aId)).data
      .length,
    1,
  );
  await a.from("ticks").delete().eq("member_id", aId);
  console.log(
    "PASS: members only (no weeks, pages or ticks without a membership), open weeks only, nothing signed out, no member edits, This week through the app, own ticks only (storage and app), no ticks for others, on unopened weeks or signed out.",
  );
} finally {
  await admin.from("weeks").delete().eq("id", future.data.id);
  await admin.auth.admin.deleteUser(bId);
}
