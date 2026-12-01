// Proves the demo member can read and cannot change anything, straight at the database.
// Local (default): makes a throwaway demo member in the local database, checks, removes it.
// Hosted: DEMO_URL, DEMO_PUBLISHABLE_KEY, DEMO_EMAIL, DEMO_PASSWORD (and EXPECT_SIGNUP_REFUSED=1) check an
// existing demo login with no service key. Nothing is ever written by a hosted check.
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const hosted = Boolean(process.env.DEMO_URL);
let url,
  key,
  email,
  password,
  admin,
  userId,
  cleanup = async () => {};
if (hosted) {
  url = process.env.DEMO_URL;
  key = process.env.DEMO_PUBLISHABLE_KEY;
  email = process.env.DEMO_EMAIL;
  password = process.env.DEMO_PASSWORD;
} else {
  const s = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
  );
  if (new URL(s.API_URL).hostname !== "127.0.0.1")
    throw new Error("Refusing non-local check.");
  url = s.API_URL;
  key = s.ANON_KEY;
  admin = createClient(url, s.SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  email = "demo-check-" + Date.now() + "@example.test";
  password = randomBytes(18).toString("base64url");
  const made = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  const id = (userId = made.data.user.id);
  await admin.from("members").insert({ member_id: id, is_practice: true });
  await admin.from("demo_users").insert({ user_id: id });
  const founderCheck = await admin.from("weeks").select("id").limit(1);
  if (!founderCheck.data?.length) {
    await admin.from("weeks").insert({
      number: 9000,
      title: "Demo check week",
      is_test: true,
      opens_at: new Date(Date.now() - 86400000).toISOString(),
      recipe: {},
      video: {},
      post: {},
    });
  }
  cleanup = async () => {
    await admin.from("weeks").delete().eq("number", 9000);
    await admin.auth.admin.deleteUser(id);
  };
}

const results = [];
function check(name, ok) {
  results.push([name, ok]);
  console.log((ok ? "PASS " : "FAIL ") + name);
}
const refused = (r) =>
  Boolean(r.error) || (Array.isArray(r.data) && r.data.length === 0);

try {
  const db = createClient(url, key, { auth: { persistSession: false } });
  const signed = await db.auth.signInWithPassword({ email, password });
  check("demo member signs in", !signed.error && Boolean(signed.data.session));
  const me = signed.data.user.id;

  const weeks = await db
    .from("weeks")
    .select("id, number")
    .order("number", { ascending: false });
  check("demo member reads the weeks", !weeks.error && weeks.data.length > 0);
  const week = weeks.data[0];
  const posts = await db
    .from("challenge_posts")
    .select("id, week_id, author_id");
  const names = await db.from("profiles").select("display_name");
  check("demo member reads the posts and names", !posts.error && !names.error);

  check(
    "profile update is refused",
    refused(
      await db
        .from("profiles")
        .update({ display_name: "Changed" })
        .eq("id", me)
        .select(),
    ),
  );
  check(
    "profile insert is refused",
    refused(
      await db
        .from("profiles")
        .upsert({ id: me, display_name: "Changed" })
        .select(),
    ),
  );
  check(
    "tick insert is refused",
    refused(
      await db
        .from("ticks")
        .insert({ week_id: week.id, thing: "recipe" })
        .select(),
    ),
  );
  const postId = randomUUID();
  check(
    "post insert is refused",
    refused(
      await db
        .from("challenge_posts")
        .insert({
          id: postId,
          week_id: week.id,
          caption: "x",
          photo_path: week.id + "/" + me + "/" + postId,
          photo_type: "image/jpeg",
        })
        .select(),
    ),
  );
  const other = posts.data?.find((p) => p.author_id !== me);
  if (other)
    check(
      "chilli insert is refused",
      refused(await db.from("chillies").insert({ post_id: other.id }).select()),
    );
  if (other) {
    check(
      "reply insert is refused",
      refused(
        await db
          .from("challenge_replies")
          .insert({ post_id: other.id, author_id: me, body: "x" })
          .select(),
      ),
    );
    const replies = await db.rpc("post_replies", { post_ids: [other.id] });
    check("demo member reads replies", !replies.error);
  }
  const png = new Blob([Uint8Array.from([137, 80, 78, 71])], {
    type: "image/png",
  });
  const upload1 = await db.storage
    .from("private-files")
    .upload(me + "/demo.png", png, { contentType: "image/png" });
  check("file upload is refused", Boolean(upload1.error));
  const upload2 = await db.storage
    .from("challenge-photos")
    .upload(week.id + "/" + me + "/" + randomUUID(), png, {
      contentType: "image/png",
    });
  check("photo upload is refused", Boolean(upload2.error));
  const pw = await db.auth.updateUser({
    password: randomBytes(18).toString("base64url"),
  });
  check("password change is refused", Boolean(pw.error));
  const mail = await db.auth.updateUser({
    email: "someone-else-" + Date.now() + "@example.test",
  });
  check("email change is refused", Boolean(mail.error));
  const again = await createClient(url, key, {
    auth: { persistSession: false },
  }).auth.signInWithPassword({ email, password });
  check("the shared login still works afterwards", !again.error);
  if (!hosted || process.env.EXPECT_SIGNUP_REFUSED === "1") {
    if (hosted) {
      const up = await createClient(url, key, {
        auth: { persistSession: false },
      }).auth.signUp({
        email: "nobody-" + Date.now() + "@example.test",
        password: randomBytes(18).toString("base64url"),
      });
      check("sign-up is refused", Boolean(up.error));
    }
  }
  if (!hosted) {
    // Control: the same tick is allowed once the user is no longer a demo user, so the refusals above are the rule's doing.
    await admin.from("demo_users").delete().eq("user_id", userId);
    const control = await db
      .from("ticks")
      .insert({ week_id: week.id, thing: "recipe" })
      .select();
    check(
      "control: the same tick works for a normal member",
      !control.error && control.data.length === 1,
    );
  }
} finally {
  await cleanup();
}
if (results.some(([, ok]) => !ok)) process.exitCode = 1;
