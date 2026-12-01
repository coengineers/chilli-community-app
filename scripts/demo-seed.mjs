// Fills a database with the made-up Chilli Community demo: Priya (the founder), the members Nadia S., Tom H.,
// Megan R., Jo W., Dev P. and Aisha K., five weeks (four past and this week), the two start pages, ten member
// posts with photos, replies from members and Priya, chillies, and the demo member's ticks.
// Safe to run again. Needs: DEMO_URL, DEMO_SERVICE_KEY, DEMO_EMAIL, DEMO_PASSWORD, CREDS_OUT.
// CREDS_OUT is a file outside the repository that receives the generated logins (written with mode 600).
// All addresses are @chilli.test: nothing real is used, and nothing is ever sent.
import { randomBytes, randomUUID } from "node:crypto";
import { readFile, writeFile, appendFile, rm, readdir } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const need = (name) => {
  const value = process.env[name];
  if (!value) throw new Error("Set " + name + ".");
  return value;
};
const url = need("DEMO_URL");
const demoEmail = need("DEMO_EMAIL");
const demoPassword = need("DEMO_PASSWORD");
const credsOut = need("CREDS_OUT");
const admin = createClient(url, need("DEMO_SERVICE_KEY"), {
  auth: { persistSession: false },
});
const content = JSON.parse(
  await readFile(
    new URL("../supabase/demo/content.json", import.meta.url),
    "utf8",
  ),
);
const photoFile = (name) =>
  readFile(
    new URL("../apps/web/public/photos/" + name + ".jpg", import.meta.url),
  );

const people = [
  { key: "priya", email: "priya@example.test", name: "Priya", founder: true },
  {
    key: "demo",
    email: demoEmail,
    name: "Demo member",
    demo: true,
    password: demoPassword,
  },
  { key: "nadia", email: "sample-19@example.test", name: "Nadia S." },
  { key: "tom", email: "sample-17@example.test", name: "Tom H." },
  { key: "megan", email: "sample-19@example.test", name: "Megan R." },
  { key: "jo", email: "sample-16@example.test", name: "Jo W." },
  ...content.members,
];
const ok = (result, what) => {
  if (result.error) throw new Error(what + ": " + result.error.message);
  return result.data;
};

const existing = ok(
  await admin.auth.admin.listUsers({ perPage: 200 }),
  "list users",
).users;
const ids = {};
await writeFile(credsOut + ".new", "", { mode: 0o600 });
for (const person of people) {
  let user = existing.find((u) => u.email === person.email);
  if (!user) {
    const password = person.password ?? randomBytes(24).toString("base64url");
    user = ok(
      await admin.auth.admin.createUser({
        email: person.email,
        password,
        email_confirm: true,
      }),
      "create " + person.key,
    ).user;
    if (!person.demo)
      await appendFile(
        credsOut + ".new",
        "- " + person.name + " (" + person.email + "): " + password + "\n",
      );
  }
  ids[person.key] = user.id;
  ok(
    await admin
      .from("profiles")
      .upsert({ id: user.id, display_name: person.name }),
    "profile " + person.key,
  );
  if (person.founder)
    ok(await admin.from("founders").upsert({ email: person.email }), "founder");
  else
    ok(
      await admin
        .from("members")
        .upsert({ member_id: user.id, is_practice: true }),
      "member " + person.key,
    );
  if (person.demo)
    ok(
      await admin.from("demo_users").upsert({ user_id: user.id }),
      "demo user",
    );
}
const generated = await readFile(credsOut + ".new", "utf8");
if (generated) await appendFile(credsOut, generated, { mode: 0o600 });
await rm(credsOut + ".new");

const day = 86400000;
// The made-up story: the club opens on Monday 16 November 2026 with Week 0, one week per week after that,
// so Week 4 is "this week" (from Monday 14 December). The database cannot hold dates in the future (it hides
// weeks that have not opened), so the weeks are stored 77 days earlier, on Mondays from 31 August 2026, and
// the app adds the same 77 days to every date it shows in the demo (demoDateShiftDays in apps/web/src/lib/client.ts).
// Week 4 stays the latest open week, so it is always "this week". Its posts are placed just before now so
// "3 hours ago" keeps working; every older post and reply shows a date on or after 16 November 2026.
const firstWeekOpens = Date.UTC(2026, 7, 31, 6);
const opensAt = (n) => firstWeekOpens + n * 7 * day;
for (const week of content.weeks) {
  ok(
    await admin.from("weeks").upsert(
      {
        number: week.number,
        title: week.title,
        is_test: false,
        is_draft: false,
        opens_at: new Date(opensAt(week.number)).toISOString(),
        recipe: week.recipe,
        video: week.video,
        post: week.post,
      },
      { onConflict: "number" },
    ),
    "week " + week.number,
  );
}
for (const page of content.startPages)
  ok(
    await admin
      .from("start_pages")
      .upsert({ ...page, is_draft: false }, { onConflict: "slug" }),
    "start page " + page.slug,
  );
const weeks = ok(await admin.from("weeks").select("id, number"), "read weeks");
const week = (n) => weeks.find((w) => w.number === n).id;

// The demo member has already ticked most of the past weeks, and two of this week's three.
for (const { week: number, things } of content.ticks)
  for (const thing of things)
    ok(
      await admin
        .from("ticks")
        .upsert(
          { member_id: ids.demo, week_id: week(number), thing },
          { onConflict: "member_id,week_id,thing", ignoreDuplicates: true },
        ),
      "tick",
    );

// Member posts with a photo each, the chillies other members gave, and the replies.
const opens = Object.fromEntries(
  content.weeks.map((w) => [
    w.number,
    w.number === 4 ? Date.now() - day : opensAt(w.number),
  ]),
);
for (const item of content.posts) {
  const weekId = week(item.week);
  const authorId = ids[item.by];
  const createdAt = new Date(
    Math.min(opens[item.week] + item.hours * 3600000, Date.now() - 600000),
  ).toISOString();
  const found = ok(
    await admin
      .from("challenge_posts")
      .select("id")
      .eq("author_id", authorId)
      .eq("week_id", weekId),
    "read posts",
  );
  let postId = found[0]?.id;
  if (!postId) {
    postId = randomUUID();
    const path = weekId + "/" + authorId + "/" + postId;
    const upload = await admin.storage
      .from("challenge-photos")
      .upload(path, await photoFile(item.photo), { contentType: "image/jpeg" });
    if (upload.error) throw new Error("photo: " + upload.error.message);
    ok(
      await admin.from("challenge_posts").insert({
        id: postId,
        week_id: weekId,
        author_id: authorId,
        caption: item.caption,
        photo_path: path,
        photo_type: "image/jpeg",
        created_at: createdAt,
      }),
      "post",
    );
  } else
    ok(
      await admin
        .from("challenge_posts")
        .update({ caption: item.caption, created_at: createdAt })
        .eq("id", postId),
      "post update",
    );
  for (const giver of item.chillies)
    ok(
      await admin
        .from("chillies")
        .upsert(
          { post_id: postId, member_id: ids[giver] },
          { onConflict: "post_id,member_id", ignoreDuplicates: true },
        ),
      "chilli",
    );
  ok(
    await admin.from("challenge_replies").delete().eq("post_id", postId),
    "clear replies",
  );
  for (const reply of item.replies)
    ok(
      await admin.from("challenge_replies").insert({
        post_id: postId,
        author_id: ids[reply.by],
        body: reply.body,
        created_at: new Date(
          Math.min(
            Date.parse(createdAt) + reply.minutes * 60000,
            Date.now() - 60000,
          ),
        ).toISOString(),
      }),
      "reply",
    );
}
// The demo member's recipe ideas: the photos in supabase/demo/ideas, each named for its title.
// Storage stamps them with the time they are uploaded; the hosted demo then has those stamps set to
// 8, 15, 22, 26 and 30 September 2026 (stored dates; the app shows them 77 days on) with one SQL update
// on storage.objects, because the storage API cannot set a creation date.
const ideasDir = new URL("../supabase/demo/ideas/", import.meta.url);
for (const name of (await readdir(ideasDir)).filter((n) => n.endsWith(".jpg")))
  ok(
    await admin.storage
      .from("private-files")
      .upload(ids.demo + "/" + name, await readFile(new URL(name, ideasDir)), {
        contentType: "image/jpeg",
        upsert: true,
      }),
    "recipe idea " + name,
  );
console.log("Demo data is in place.");
