import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { later } from "../../apps/web/src/features/weeks/later";
import { readFile } from "node:fs/promises";
import {
  admin,
  api,
  askApp,
  bigTestPhoto,
  displayName,
  memberA,
  postDirect,
  postPhoto,
  testDocument,
  testPhoto,
  testPhoto2,
  noSidewaysScroll,
  practicePerson,
  removePostsBy,
  session,
  signIn,
  weekIds,
} from "./challenge-helpers";
import {
  connectPractice,
  practiceFounder,
  practiceSale,
  removeMemberships,
  sendToApp,
} from "./gumroad-helpers";
test("a member sees the week's posts under the challenge post, empty to start", async ({
  page,
}) => {
  // The local database holds practice posts only: clear this week's, so it starts empty.
  const { thisWeek } = await weekIds();
  const { data } = await admin()
    .from("challenge_posts")
    .select("author_id")
    .eq("week_id", thisWeek);
  for (const author of new Set(data!.map((row) => row.author_id as string)))
    await removePostsBy(author);
  await signIn(page);
  await page.goto("/this-week");
  const posts = page.getByRole("region", { name: "The week’s posts" });
  await expect(posts).toContainText(
    "Beginners on the same week as you. Only members see this.",
  );
  await expect(posts).toContainText(
    "No posts yet this week. Be the first: post your photo.",
  );
  await noSidewaysScroll(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
test("someone signed in who is not a member sees no posts, and the app refuses them", async ({
  page,
}, testInfo) => {
  const stranger = await practicePerson("Practice Not Member", false);
  const member = await practicePerson("Practice Ben");
  const { thisWeek } = await weekIds();
  const id = crypto.randomUUID();
  // A practice post by a member, added directly, so there is something to hide.
  await admin()
    .from("challenge_posts")
    .insert({
      id,
      week_id: thisWeek,
      author_id: member.id,
      caption: "Practice post " + testInfo.project.name,
      photo_path: thisWeek + "/" + member.id + "/" + id,
      photo_type: "image/jpeg",
    });
  try {
    await signIn(page, stranger.login);
    await page.goto("/this-week");
    // Epic 3: without a membership, This week is the membership-not-active page.
    await expect(
      page.getByRole("heading", {
        name: "Your Chilli membership isn’t active yet.",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "The week’s posts" }),
    ).toHaveCount(0);
    await expect(page.getByText("Practice post")).toHaveCount(0);
    await expect(page.getByText("Practice Ben")).toHaveCount(0);
    const asked = await askApp(
      "weekPosts",
      (await session(stranger.login)).token,
      { weekId: thisWeek },
    );
    expect(asked.body.result.data).toEqual({ member: false, posts: [] });
    // Straight to storage as the non-member: nothing, and no names.
    const direct = await (
      await session(stranger.login)
    ).client
      .from("challenge_posts")
      .select("id");
    expect(direct.data).toEqual([]);
    const names = await (
      await session(stranger.login)
    ).client
      .from("profiles")
      .select("id")
      .eq("id", member.id);
    expect(names.data).toEqual([]);
    // Signed out: refused.
    expect((await askApp("weekPosts", null, { weekId: thisWeek })).status).toBe(
      401,
    );
  } finally {
    await stranger.remove();
    await member.remove();
  }
});
test("members only ever see posts from members", async ({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Storage rules are independent of the browser.",
  );
  const ben = await practicePerson("Practice Ben");
  const a = await session(await memberA());
  const { thisWeek } = await weekIds();
  const id = crypto.randomUUID();
  await admin()
    .from("challenge_posts")
    .insert({
      id,
      week_id: thisWeek,
      author_id: ben.id,
      caption: "Practice post by Ben",
      photo_path: thisWeek + "/" + ben.id + "/" + id,
      photo_type: "image/jpeg",
    });
  try {
    let seen = await askApp("weekPosts", a.token, { weekId: thisWeek });
    expect(seen.body.result.data.member).toBe(true);
    expect(
      seen.body.result.data.posts.find((p: { id: string }) => p.id === id),
    ).toMatchObject({ author: "Practice Ben", mine: false, chillies: 0 });
    // Ben is taken off the member list: his post goes for everyone.
    await admin().from("members").delete().eq("member_id", ben.id);
    seen = await askApp("weekPosts", a.token, { weekId: thisWeek });
    expect(
      seen.body.result.data.posts.some((p: { id: string }) => p.id === id),
    ).toBe(false);
    const benAsks = await askApp(
      "weekPosts",
      (await session(ben.login)).token,
      {
        weekId: thisWeek,
      },
    );
    expect(benAsks.body.result.data).toEqual({ member: false, posts: [] });
  } finally {
    await ben.remove();
  }
});
test("a member posts a photo with a caption, and another member sees it with its photo", async ({
  page,
  browser,
}, testInfo) => {
  const login = await memberA();
  const a = await session(login);
  await removePostsBy(a.id);
  const name = await displayName(login);
  const ben = await practicePerson("Practice Ben");
  const caption =
    "Practice post: my kitchen windowsill faces south (" +
    testInfo.project.name +
    ")";
  try {
    await signIn(page);
    await page.goto("/this-week");
    await postPhoto(page, testPhoto, caption);
    const posts = page.getByRole("region", { name: "The week’s posts" });
    await expect(
      posts.getByText("Posted to this week’s challenge."),
    ).toBeVisible();
    const first = posts.getByRole("listitem").first();
    await expect(first).toContainText(name);
    await expect(first).toContainText(caption);
    await expect(first).toContainText("0 chillies");
    await expect(
      first.getByRole("img", { name: "Photo by " + name + ": " + caption }),
    ).toBeVisible();
    await noSidewaysScroll(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    // Member B sees it, with its photo.
    const other = await browser.newContext({ ...testInfo.project.use });
    const pageB = await other.newPage();
    await signIn(pageB, ben.login);
    await pageB.goto("/this-week");
    const postsB = pageB.getByRole("region", { name: "The week’s posts" });
    await expect(postsB.getByRole("listitem").first()).toContainText(caption);
    await expect(
      postsB.getByRole("img", { name: "Photo by " + name + ": " + caption }),
    ).toBeVisible();
    await other.close();
  } finally {
    await removePostsBy(a.id);
    await ben.remove();
  }
});
test("a photo from a phone's camera over 2 MB posts without resizing, and fits a phone", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "mobile" && testInfo.project.name !== "desktop",
    "Canvas drawing is checked on Chromium.",
  );
  const a = await session(await memberA());
  await removePostsBy(a.id);
  try {
    await signIn(page);
    await page.goto("/this-week");
    const big = await bigTestPhoto(page);
    expect(big.buffer.byteLength).toBeGreaterThan(2 * 1024 * 1024);
    await postPhoto(page, big, "Practice post: a big camera photo");
    const posts = page.getByRole("region", { name: "The week’s posts" });
    await expect(
      posts.getByText("Posted to this week’s challenge."),
    ).toBeVisible();
    await expect(
      posts.getByRole("listitem").first().getByRole("img"),
    ).toBeVisible();
    const { data } = await admin()
      .storage.from("challenge-photos")
      .list((await weekIds()).thisWeek + "/" + a.id);
    expect(data!.length).toBe(1);
    expect(data![0].metadata!.size).toBeLessThan(2 * 1024 * 1024);
    await noSidewaysScroll(page);
  } finally {
    await removePostsBy(a.id);
  }
});
test("only photos can be posted: a document is refused and nothing is posted", async ({
  page,
}) => {
  const a = await session(await memberA());
  await removePostsBy(a.id);
  await signIn(page);
  await page.goto("/this-week");
  const posts = page.getByRole("region", { name: "The week’s posts" });
  await posts.getByRole("button", { name: "Post your photo" }).click();
  await posts
    .getByLabel("Say something (optional)")
    .fill("Practice words kept");
  await posts.locator('input[type="file"]').setInputFiles(testDocument());
  await expect(posts.getByRole("alert")).toContainText(
    "Only photos can be posted. Choose a JPG, PNG or WebP photo.",
  );
  await expect(posts.getByLabel("Say something (optional)")).toHaveValue(
    "Practice words kept",
  );
  await posts.getByRole("button", { name: "Post", exact: true }).click();
  await expect(posts.getByRole("alert")).toContainText("Choose a photo first.");
  // Straight to the app: a document, or a document called a photo, is refused too.
  const doc = testDocument();
  expect(
    (
      await postDirect(
        a.token,
        { weekId: (await weekIds()).thisWeek },
        { bytes: doc.buffer, type: "application/pdf" },
      )
    ).status,
  ).toBe(415);
  expect(
    (
      await postDirect(
        a.token,
        { weekId: (await weekIds()).thisWeek },
        { bytes: doc.buffer, type: "image/jpeg" },
      )
    ).status,
  ).toBe(415);
  const { data } = await admin()
    .from("challenge_posts")
    .select("id")
    .eq("author_id", a.id);
  expect(data).toEqual([]);
});
test("photos are for members only: nothing signed out or for a non-member, and never posted as someone else", async ({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Storage rules are independent of the browser.",
  );
  const a = await session(await memberA());
  await removePostsBy(a.id);
  const stranger = await practicePerson("Practice Not Member", false);
  const ben = await practicePerson("Practice Ben");
  const { thisWeek } = await weekIds();
  const bytes = await readFile(testPhoto);
  try {
    const id = crypto.randomUUID();
    expect(
      (
        await postDirect(
          a.token,
          { id, weekId: thisWeek, caption: "Practice" },
          { bytes, type: "image/jpeg" },
        )
      ).status,
    ).toBe(201);
    // Sending the same post again keeps it once.
    expect(
      (
        await postDirect(
          a.token,
          { id, weekId: thisWeek, caption: "Practice" },
          { bytes, type: "image/jpeg" },
        )
      ).status,
    ).toBe(201);
    const kept = await admin()
      .from("challenge_posts")
      .select("id")
      .eq("author_id", a.id);
    expect(kept.data!.length).toBe(1);
    const photoAddress = api + "/challenge/photos/" + id;
    // Signed out: no photo.
    const signedOut = await fetch(photoAddress);
    expect(signedOut.status).toBe(401);
    expect(signedOut.headers.get("content-type")).not.toContain("image");
    // Signed in but not a member: no photo, no posting.
    const s = await session(stranger.login);
    expect(
      (
        await fetch(photoAddress, {
          headers: { Authorization: "Bearer " + s.token },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await postDirect(
          s.token,
          { weekId: thisWeek },
          { bytes, type: "image/jpeg" },
        )
      ).status,
    ).toBe(403);
    const straight = await s.client.storage
      .from("challenge-photos")
      .download(thisWeek + "/" + a.id + "/" + id);
    expect(straight.data).toBeNull();
    // Another member sees the photo through the app.
    const b = await session(ben.login);
    const seen = await fetch(photoAddress, {
      headers: { Authorization: "Bearer " + b.token },
    });
    expect(seen.status).toBe(200);
    expect(seen.headers.get("content-type")).toBe("image/jpeg");
    // Ben cannot post as A, or put a photo in A's place, or post to a week that has not opened.
    const forged = await b.client.from("challenge_posts").insert({
      id: crypto.randomUUID(),
      week_id: thisWeek,
      author_id: a.id,
      caption: "Not mine",
      photo_path: "x",
      photo_type: "image/jpeg",
    });
    expect(forged.error).not.toBeNull();
    const intoA = await b.client.storage
      .from("challenge-photos")
      .upload(thisWeek + "/" + a.id + "/" + crypto.randomUUID(), bytes, {
        contentType: "image/jpeg",
      });
    expect(intoA.error).not.toBeNull();
    const future = await admin()
      .from("weeks")
      .insert({
        number: 9500 + Math.floor(Math.random() * 400),
        title: "Practice week not open yet",
        is_test: true,
        opens_at: new Date(Date.now() + 7 * 864e5).toISOString(),
        recipe: {},
        video: {},
        post: {},
      })
      .select("id")
      .single();
    try {
      expect(
        (
          await postDirect(
            b.token,
            { weekId: future.data!.id },
            { bytes, type: "image/jpeg" },
          )
        ).status,
      ).toBe(400);
    } finally {
      await admin().from("weeks").delete().eq("id", future.data!.id);
    }
    const bPosts = await admin()
      .from("challenge_posts")
      .select("id")
      .eq("author_id", ben.id);
    expect(bPosts.data).toEqual([]);
  } finally {
    await removePostsBy(a.id);
    await stranger.remove();
    await ben.remove();
  }
});
test("someone signed out holding a post's addresses sees the sign-in page and no photo", async ({
  page,
}) => {
  const a = await session(await memberA());
  await removePostsBy(a.id);
  const { thisWeek } = await weekIds();
  const id = crypto.randomUUID();
  await postDirect(
    a.token,
    { id, weekId: thisWeek, caption: "Practice" },
    { bytes: await readFile(testPhoto), type: "image/jpeg" },
  );
  try {
    await page.goto("/this-week");
    await expect(
      page.getByRole("heading", { name: "Welcome back." }),
    ).toBeVisible();
    await expect(page.getByText("The week’s posts")).toHaveCount(0);
    const response = await page.goto(api + "/challenge/photos/" + id);
    expect(response!.status()).toBe(401);
    await expect(page.locator("img")).toHaveCount(0);
    await expect(page.getByText("Please sign in to continue.")).toBeVisible();
  } finally {
    await removePostsBy(a.id);
  }
});
test("each week keeps its own posts", async ({ page }) => {
  const a = await session(await memberA());
  await removePostsBy(a.id);
  const { thisWeek, testWeek } = await weekIds();
  const bytes = await readFile(testPhoto2);
  await postDirect(
    a.token,
    { weekId: testWeek, caption: "Practice post on the test week" },
    { bytes, type: "image/jpeg" },
  );
  await postDirect(
    a.token,
    { weekId: thisWeek, caption: "Practice post on this week" },
    { bytes, type: "image/jpeg" },
  );
  try {
    await signIn(page);
    const posts = page.getByRole("region", { name: "The week’s posts" });
    if (later.pastWeeks) {
      await page.goto("/weeks/0");
      await expect(posts).toContainText("Practice post on the test week");
      await expect(posts).not.toContainText("Practice post on this week");
    }
    await page.goto("/this-week");
    await expect(posts).toContainText("Practice post on this week");
    await expect(posts).not.toContainText("Practice post on the test week");
  } finally {
    await removePostsBy(a.id);
  }
});
test("a member gives one chilli to another member's post, keeps it after a reload, and takes it back", async ({
  page,
}, testInfo) => {
  const a = await session(await memberA());
  await removePostsBy(a.id);
  const ben = await practicePerson("Practice Ben");
  const { thisWeek } = await weekIds();
  const caption = "Practice post for chillies (" + testInfo.project.name + ")";
  await postDirect(
    a.token,
    { weekId: thisWeek, caption },
    { bytes: await readFile(testPhoto), type: "image/jpeg" },
  );
  try {
    await signIn(page, ben.login);
    await page.goto("/this-week");
    const post = page.getByRole("listitem").filter({ hasText: caption });
    const chilli = post.getByRole("button", { name: "Chilli" });
    await expect(chilli).toHaveAttribute("aria-pressed", "false");
    await expect(post).toContainText("0 chillies");
    await chilli.click();
    await expect(post).toContainText("1 chilli · You gave a chilli");
    await expect(chilli).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(post).toContainText("1 chilli · You gave a chilli");
    await post.getByRole("button", { name: "Chilli" }).click();
    await expect(post).toContainText("0 chillies");
    await expect(post).not.toContainText("You gave a chilli");
    // Ben's own post has its count and no chilli button.
    await postPhoto(
      page,
      testPhoto2,
      "Practice post by Ben (" + testInfo.project.name + ")",
    );
    const own = page
      .getByRole("listitem")
      .filter({ hasText: "Practice post by Ben" });
    await expect(own).toContainText("0 chillies");
    await expect(own.getByRole("button", { name: "Chilli" })).toHaveCount(0);
    await noSidewaysScroll(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  } finally {
    await removePostsBy(a.id);
    await ben.remove();
  }
});
test("chillies by asking the app directly: once per member, never your own, never who gave them", async ({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Storage rules are independent of the browser.",
  );
  const a = await session(await memberA());
  await removePostsBy(a.id);
  const ben = await practicePerson("Practice Ben");
  const stranger = await practicePerson("Practice Not Member", false);
  const { thisWeek } = await weekIds();
  const bytes = await readFile(testPhoto);
  const postA = crypto.randomUUID();
  const postB = crypto.randomUUID();
  await postDirect(
    a.token,
    { id: postA, weekId: thisWeek },
    { bytes, type: "image/jpeg" },
  );
  try {
    const b = await session(ben.login);
    await postDirect(
      b.token,
      { id: postB, weekId: thisWeek },
      { bytes, type: "image/jpeg" },
    );
    const give = (token: string, postId: string, yes = true) =>
      askApp("chilli", token, { postId, give: yes }, true);
    expect((await give(b.token, postA)).body.result.data).toEqual({
      postId: postA,
      chillies: 1,
      gaveChilli: true,
    });
    expect((await give(b.token, postA)).body.result.data.chillies).toBe(1);
    // Ben cannot chilli his own post, through the app or straight to storage.
    expect((await give(b.token, postB)).status).toBe(400);
    expect(
      (await b.client.from("chillies").insert({ post_id: postB })).error,
    ).not.toBeNull();
    // Nor give a chilli in A's name.
    expect(
      (
        await b.client
          .from("chillies")
          .insert({ post_id: postB, member_id: a.id })
      ).error,
    ).not.toBeNull();
    // A sees the count, but not who gave it.
    const seen = await askApp("weekPosts", a.token, { weekId: thisWeek });
    expect(
      seen.body.result.data.posts.find((p: { id: string }) => p.id === postA),
    ).toMatchObject({ chillies: 1, gaveChilli: false, mine: true });
    expect(
      (await a.client.from("chillies").select("member_id").eq("post_id", postA))
        .data,
    ).toEqual([]);
    // Someone not on the member list cannot give one, or see counts.
    const s = await session(stranger.login);
    expect((await give(s.token, postA)).status).toBe(403);
    expect(
      (await s.client.rpc("chilli_counts", { post_ids: [postA] })).data,
    ).toEqual([]);
    // Signed out: refused.
    expect(
      (await askApp("chilli", null, { postId: postA, give: true }, true))
        .status,
    ).toBe(401);
  } finally {
    await removePostsBy(a.id);
    await ben.remove();
    await stranger.remove();
  }
});
test("a member removes their own post after a confirm step, and it goes for everyone with its photo", async ({
  page,
  browser,
}, testInfo) => {
  const a = await session(await memberA());
  await removePostsBy(a.id);
  const ben = await practicePerson("Practice Ben");
  const { thisWeek } = await weekIds();
  const caption = "Practice post to remove (" + testInfo.project.name + ")";
  const id = crypto.randomUUID();
  await postDirect(
    a.token,
    { id, weekId: thisWeek, caption },
    { bytes: await readFile(testPhoto), type: "image/jpeg" },
  );
  const other = await browser.newContext({ ...testInfo.project.use });
  try {
    // B sees A's post with no remove option.
    const pageB = await other.newPage();
    await signIn(pageB, ben.login);
    await pageB.goto("/this-week");
    const seenByB = pageB.getByRole("listitem").filter({ hasText: caption });
    await expect(seenByB).toBeVisible();
    await expect(seenByB.getByRole("button", { name: "Remove" })).toHaveCount(
      0,
    );
    // A removes it, with a confirm step first.
    await signIn(page);
    await page.goto("/this-week");
    const mine = page.getByRole("listitem").filter({ hasText: caption });
    await mine.getByRole("button", { name: "Remove" }).click();
    const confirm = page.getByRole("alertdialog", {
      name: "Remove your post?",
    });
    await expect(confirm).toContainText("This cannot be undone.");
    await confirm.getByRole("button", { name: "Keep post" }).click();
    await expect(mine).toBeVisible();
    await mine.getByRole("button", { name: "Remove" }).click();
    await confirm.getByRole("button", { name: "Remove post" }).click();
    await expect(page.getByText(caption)).toHaveCount(0);
    await pageB.reload();
    await expect(
      pageB.getByRole("region", { name: "The week’s posts" }),
    ).toBeVisible();
    await expect(pageB.getByText(caption)).toHaveCount(0);
    const photo = await fetch(api + "/challenge/photos/" + id, {
      headers: { Authorization: "Bearer " + (await session(ben.login)).token },
    });
    expect(photo.status).toBe(404);
    const files = await admin()
      .storage.from("challenge-photos")
      .list(thisWeek + "/" + a.id);
    expect(files.data).toEqual([]);
  } finally {
    await other.close();
    await removePostsBy(a.id);
    await ben.remove();
  }
});
test("nobody removes someone else's post, through the app or straight to storage", async ({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Storage rules are independent of the browser.",
  );
  const a = await session(await memberA());
  await removePostsBy(a.id);
  const ben = await practicePerson("Practice Ben");
  const { thisWeek } = await weekIds();
  const id = crypto.randomUUID();
  await postDirect(
    a.token,
    { id, weekId: thisWeek, caption: "Practice" },
    { bytes: await readFile(testPhoto), type: "image/jpeg" },
  );
  try {
    const b = await session(ben.login);
    expect(
      (await askApp("removePost", b.token, { postId: id }, true)).status,
    ).toBe(400);
    await b.client.from("challenge_posts").delete().eq("id", id);
    await b.client.storage
      .from("challenge-photos")
      .remove([thisWeek + "/" + a.id + "/" + id]);
    expect(
      (await admin().from("challenge_posts").select("id").eq("id", id)).data!
        .length,
    ).toBe(1);
    expect(
      (
        await admin()
          .storage.from("challenge-photos")
          .list(thisWeek + "/" + a.id)
      ).data!.length,
    ).toBe(1);
    expect(
      (await askApp("removePost", null, { postId: id }, true)).status,
    ).toBe(401);
  } finally {
    await removePostsBy(a.id);
    await ben.remove();
  }
});
test("a post that does not send says so, keeps the photo and words, and posts once on Try again", async ({
  page,
  context,
}, testInfo) => {
  const a = await session(await memberA());
  await removePostsBy(a.id);
  const caption = "Practice post sent twice (" + testInfo.project.name + ")";
  try {
    await signIn(page);
    await page.goto("/this-week");
    const posts = page.getByRole("region", { name: "The week’s posts" });
    await posts.getByRole("button", { name: "Post your photo" }).click();
    await posts.locator('input[type="file"]').setInputFiles(testPhoto);
    await expect(
      posts.getByRole("img", { name: "Your chosen photo" }),
    ).toBeVisible();
    await posts.getByLabel("Say something (optional)").fill(caption);
    await context.setOffline(true);
    // Posted from the keyboard, so the check also shows focus stays on Post.
    await posts.getByRole("button", { name: "Post", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(posts.getByRole("alert")).toContainText(
      "Your post didn’t send. Check your connection and try again.",
    );
    await expect(
      posts.getByRole("img", { name: "Your chosen photo" }),
    ).toBeVisible();
    await expect(posts.getByLabel("Say something (optional)")).toHaveValue(
      caption,
    );
    // A keyboard user keeps their place on Post.
    await expect(
      posts.getByRole("button", { name: "Post", exact: true }),
    ).toBeFocused();
    await context.setOffline(false);
    await posts.getByRole("button", { name: "Try again" }).click();
    await expect(
      posts.getByText("Posted to this week’s challenge."),
    ).toBeVisible();
    await expect(
      posts.getByRole("listitem").filter({ hasText: caption }),
    ).toHaveCount(1);
    // A post that reached the app before the connection dropped is still kept once.
    const { data } = await admin()
      .from("challenge_posts")
      .select("id")
      .eq("author_id", a.id);
    expect(data!.length).toBe(1);
  } finally {
    await context.setOffline(false);
    await removePostsBy(a.id);
  }
});
test("a post whose answer is lost on the way back is kept once when sent again", async ({
  page,
}) => {
  const a = await session(await memberA());
  await removePostsBy(a.id);
  try {
    await signIn(page);
    await page.goto("/this-week");
    // The post reaches the app, but the answer never comes back.
    await page.route("**/api/challenge/posts", async (route) => {
      await route.fetch();
      await route.abort();
    });
    await postPhoto(page, testPhoto, "Practice post, answer lost");
    const posts = page.getByRole("region", { name: "The week’s posts" });
    await expect(posts.getByRole("alert")).toContainText(
      "Your post didn’t send.",
    );
    await page.unroute("**/api/challenge/posts");
    await posts.getByRole("button", { name: "Try again" }).click();
    await expect(
      posts.getByText("Posted to this week’s challenge."),
    ).toBeVisible();
    await expect(
      posts
        .getByRole("listitem")
        .filter({ hasText: "Practice post, answer lost" }),
    ).toHaveCount(1);
  } finally {
    await removePostsBy(a.id);
  }
});
test("the week's posts that cannot load say so, while the recipe, video and job still show", async ({
  page,
}) => {
  await signIn(page);
  await page.route("**/api/trpc/**weekPosts**", (route) => route.abort());
  await page.goto("/this-week");
  const posts = page.getByRole("region", { name: "The week’s posts" });
  await expect(posts.getByRole("alert")).toContainText(
    "We can’t load the week’s posts right now.",
  );
  await expect(
    page.getByRole("heading", { name: "Simple chilli oil", exact: true }),
  ).toBeVisible();
  await expect(page.locator("video")).toBeVisible();
  await expect(page.getByText("This week's job:")).toBeVisible();
  await page.unroute("**/api/trpc/**weekPosts**");
  await posts.getByRole("button", { name: "Try again" }).click();
  await expect(
    posts.getByText("Beginners on the same week as you."),
  ).toBeVisible();
});
test("a chilli or a removal that does not save says so, stays as it was, and works on Try again", async ({
  page,
  context,
  browser,
}, testInfo) => {
  const a = await session(await memberA());
  await removePostsBy(a.id);
  const ben = await practicePerson("Practice Ben");
  const { thisWeek } = await weekIds();
  const caption = "Practice post for failures (" + testInfo.project.name + ")";
  await postDirect(
    a.token,
    { weekId: thisWeek, caption },
    { bytes: await readFile(testPhoto), type: "image/jpeg" },
  );
  const other = await browser.newContext({ ...testInfo.project.use });
  try {
    const pageB = await other.newPage();
    await signIn(pageB, ben.login);
    await pageB.goto("/this-week");
    const post = pageB.getByRole("listitem").filter({ hasText: caption });
    await expect(post.getByRole("img")).toBeVisible();
    await other.setOffline(true);
    await post.getByRole("button", { name: "Chilli" }).click();
    await expect(post.getByRole("alert")).toContainText(
      "That chilli didn’t save. Try again.",
    );
    await expect(post.getByRole("button", { name: "Chilli" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(post).toContainText("0 chillies");
    await other.setOffline(false);
    await post.getByRole("button", { name: "Try again" }).click();
    await expect(post).toContainText("1 chilli · You gave a chilli");
    // A removes the post with the connection off: it stays, and Try again removes it.
    await signIn(page);
    await page.goto("/this-week");
    const mine = page.getByRole("listitem").filter({ hasText: caption });
    await expect(mine).toContainText("1 chilli · Your post");
    await context.setOffline(true);
    await mine.getByRole("button", { name: "Remove" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Remove post" })
      .click();
    await expect(mine.getByRole("alert")).toContainText(
      "Your post wasn’t removed. Try again.",
    );
    await expect(mine.getByRole("img")).toBeVisible();
    await context.setOffline(false);
    await mine.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText(caption)).toHaveCount(0);
  } finally {
    await context.setOffline(false);
    await other.close();
    await removePostsBy(a.id);
    await ben.remove();
  }
});
test("a sign-in that has run out while posting asks the member to sign in again, and nothing is posted", async ({
  page,
}) => {
  const a = await session(await memberA());
  await removePostsBy(a.id);
  try {
    await signIn(page);
    await page.goto("/this-week");
    const posts = page.getByRole("region", { name: "The week’s posts" });
    await posts.getByRole("button", { name: "Post your photo" }).click();
    await posts.locator('input[type="file"]').setInputFiles(testPhoto);
    await expect(
      posts.getByRole("img", { name: "Your chosen photo" }),
    ).toBeVisible();
    await posts
      .getByLabel("Say something (optional)")
      .fill("Practice post after sign-in ran out");
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage))
        if (key.startsWith("sb-") && key.endsWith("-auth-token")) {
          const session = JSON.parse(localStorage.getItem(key)!);
          session.access_token =
            "ended." + session.access_token.split(".")[1] + ".x";
          localStorage.setItem(key, JSON.stringify(session));
        }
    });
    await posts.getByRole("button", { name: "Post", exact: true }).click();
    await expect(posts.getByRole("alert")).toContainText(
      "Your session has ended. Please sign in again.",
    );
    const { data } = await admin()
      .from("challenge_posts")
      .select("id")
      .eq("author_id", a.id);
    expect(data).toEqual([]);
    await posts.getByRole("button", { name: "Sign in again" }).click();
    await expect(
      page.getByRole("heading", { name: "Welcome back." }),
    ).toBeVisible();
    await signIn(page);
    await page.goto("/this-week");
    await postPhoto(page, testPhoto, "Practice post after sign-in ran out");
    await expect(
      page.getByText("Posted to this week’s challenge."),
    ).toBeVisible();
  } finally {
    await removePostsBy(a.id);
  }
});
test("the chilli keeps keyboard focus while it saves, so Space can take it back", async ({
  page,
}, testInfo) => {
  const a = await session(await memberA());
  await removePostsBy(a.id);
  const ben = await practicePerson("Practice Ben");
  const { thisWeek } = await weekIds();
  const caption =
    "Practice post for the keyboard (" + testInfo.project.name + ")";
  await postDirect(
    a.token,
    { weekId: thisWeek, caption },
    { bytes: await readFile(testPhoto), type: "image/jpeg" },
  );
  try {
    await signIn(page, ben.login);
    await page.goto("/this-week");
    const post = page.getByRole("listitem").filter({ hasText: caption });
    const chilli = post.getByRole("button", { name: "Chilli" });
    await chilli.focus();
    await page.keyboard.press("Space");
    await expect(post).toContainText("1 chilli · You gave a chilli");
    await expect(chilli).toBeFocused();
    await page.keyboard.press("Space");
    await expect(post).toContainText("0 chillies");
    await expect(chilli).toHaveAttribute("aria-pressed", "false");
    await expect(chilli).toBeFocused();
  } finally {
    await removePostsBy(a.id);
    await ben.remove();
  }
});
test("a member let in by a Gumroad sale, and Priya, see the week's posts, post and give a chilli", async ({
  page,
  browser,
}, testInfo) => {
  // Found by the user test pack (week 18, issue U2): the challenge asked only the practice list.
  const founder = await practiceFounder();
  const product =
    "practice-product-" + testInfo.project.name + "-" + Date.now();
  const paid = await practicePerson(
    "Practice Paid " + testInfo.project.name,
    false,
  );
  const other = await browser.newContext({ ...testInfo.project.use });
  const caption =
    "Practice post by a paying member (" + testInfo.project.name + ")";
  try {
    const key = await connectPractice(founder.login, product);
    expect(await sendToApp(key, practiceSale(product, paid.login.email))).toBe(
      200,
    );
    // The paying member sees the week's posts and posts a photo.
    await signIn(page, paid.login);
    await page.goto("/this-week");
    const posts = page.getByRole("region", { name: "The week’s posts" });
    await expect(
      posts.getByText("The week’s posts are for Chilli members."),
    ).toHaveCount(0);
    await postPhoto(page, testPhoto, caption);
    await expect(
      posts.getByText("Posted to this week’s challenge."),
    ).toBeVisible();
    await expect(posts.getByRole("listitem").first()).toContainText(caption);
    // Priya sees it and gives it a chilli.
    const johnPage = await other.newPage();
    await signIn(johnPage, founder.login);
    await johnPage.goto("/this-week");
    const post = johnPage.getByRole("listitem").filter({ hasText: caption });
    await expect(post).toBeVisible();
    await post.getByRole("button", { name: "Chilli" }).click();
    await expect(post).toContainText("1 chilli");
    // Once the membership ends, the paying member's post goes for everyone.
    await removeMemberships(paid.login.email);
    await johnPage.reload();
    await expect(
      johnPage.getByRole("region", { name: "The week’s posts" }),
    ).toBeVisible();
    await expect(johnPage.getByText(caption)).toHaveCount(0);
  } finally {
    await other.close();
    await removeMemberships(paid.login.email);
    await paid.remove();
    await founder.remove();
  }
});
