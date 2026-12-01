// Shared helpers for the challenge checks (Epic 2). Local practice data only.
import { expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
export type Login = { email: string; password: string };
export const api = "http://127.0.0.1:21924/api";
export function local() {
  const status = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
  );
  if (new URL(status.API_URL).hostname !== "127.0.0.1")
    throw Error("Challenge checks use the local database only.");
  return status as {
    API_URL: string;
    ANON_KEY: string;
    SERVICE_ROLE_KEY: string;
  };
}
export function admin() {
  const status = local();
  return createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
}
export function anon() {
  const status = local();
  return createClient(status.API_URL, status.ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export async function memberA(): Promise<Login> {
  return JSON.parse(await readFile(".local/reviewer.json", "utf8"));
}
/** Signs in without a browser and returns the person's id and access token. */
export async function session(login: Login) {
  const client = anon();
  const { data, error } = await client.auth.signInWithPassword(login);
  if (error || !data.session) throw Error("Practice sign-in failed.");
  return { client, id: data.user.id, token: data.session.access_token };
}
/** A practice person, on the member list or not, removed with everything they posted. */
export async function practicePerson(name: string, member = true) {
  const db = admin();
  const login = {
    email:
      "practice-" +
      name.toLowerCase().replace(/\W+/g, "-") +
      "-" +
      Date.now() +
      "@example.test",
    password: randomBytes(24).toString("base64url"),
  };
  const created = await db.auth.admin.createUser({
    ...login,
    email_confirm: true,
  });
  const id = created.data.user!.id;
  await db.from("profiles").upsert({ id, display_name: name });
  if (member)
    await db.from("members").insert({ member_id: id, is_practice: true });
  return {
    login,
    id,
    name,
    remove: async () => {
      await removePostsBy(id);
      await db.auth.admin.deleteUser(id);
    },
  };
}
/** Removes a practice person's posts and their photos (practice data only). */
export async function removePostsBy(authorId: string) {
  const db = admin();
  const { data } = await db
    .from("challenge_posts")
    .select("photo_path")
    .eq("author_id", authorId);
  if (data?.length)
    await db.storage
      .from("challenge-photos")
      .remove(data.map((row) => row.photo_path));
  await db.from("challenge_posts").delete().eq("author_id", authorId);
}
export async function weekIds() {
  const { data } = await admin().from("weeks").select("id, number");
  const byNumber = new Map(data!.map((w) => [w.number, w.id as string]));
  return { thisWeek: byNumber.get(1)!, testWeek: byNumber.get(0)! };
}
export async function signIn(page: Page, who?: Login) {
  const fixture = who ?? (await memberA());
  await page.goto("/");
  await page.getByLabel("Email address").fill(fixture.email);
  await page.getByLabel("Password", { exact: true }).fill(fixture.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  // Home for a member; the membership-not-active page for anyone else (Epic 3).
  await expect(
    page
      .getByRole("heading", {
        name: "This week’s recipe, video and job, in one place.",
      })
      .or(
        page.getByRole("heading", {
          name: "Your Chilli membership isn’t active yet.",
        }),
      ),
  ).toBeVisible();
}
export async function noSidewaysScroll(page: Page) {
  const width = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(width.content).toBeLessThanOrEqual(width.viewport);
}
/** Asks the app's typed link directly, as the signed-in person (or signed out). */
export async function askApp(
  path: string,
  token: string | null,
  input?: unknown,
  mutation = false,
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = "Bearer " + token;
  const url =
    api +
    "/trpc/" +
    path +
    (mutation || input === undefined
      ? ""
      : "?input=" + encodeURIComponent(JSON.stringify(input)));
  const response = await fetch(url, {
    method: mutation ? "POST" : "GET",
    headers,
    body: mutation ? JSON.stringify(input) : undefined,
  });
  // The shape is checked by each test's own expectations.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body: any = await response.json().catch(() => null);
  return { status: response.status, body };
}
export const testPhoto = "tests/fixtures/challenge/test-photo-windowsill.jpg";
export const testPhoto2 = "tests/fixtures/challenge/test-photo-chilli-oil.jpg";
/** A big generated test photo (over 2 MB, like a phone camera's), drawn in the browser. */
export async function bigTestPhoto(page: Page) {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 4032;
    canvas.height = 3024;
    const context = canvas.getContext("2d")!;
    const pixels = context.createImageData(canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] = 150 + Math.random() * 100;
      pixels.data[i + 1] = 170 + Math.random() * 80;
      pixels.data[i + 2] = 120 + Math.random() * 60;
      pixels.data[i + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
    context.fillStyle = "#232421";
    context.fillRect(0, 2700, 4032, 324);
    context.fillStyle = "#fbfaf8";
    context.font = "bold 150px sans-serif";
    context.fillText("TEST PHOTO, generated for the app's checks", 120, 2920);
    const blob: Blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b!), "image/jpeg", 0.95),
    );
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let text = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  });
  return {
    name: "test-photo-big-camera.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from(base64, "base64"),
  };
}
/** A one-line test document, for the "only photos" check. */
export function testDocument() {
  const text =
    "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 100]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
  return {
    name: "test-document.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(text),
  };
}
export async function displayName(login: Login) {
  const { client, id } = await session(login);
  const { data } = await client
    .from("profiles")
    .select("display_name")
    .eq("id", id)
    .maybeSingle();
  return (
    (data?.display_name as string | undefined)?.trim() || "A Chilli member"
  );
}
/** Posts through the post form on the page the member is on. */
export async function postPhoto(
  page: Page,
  file: string | { name: string; mimeType: string; buffer: Buffer },
  caption: string,
) {
  const posts = page.getByRole("region", { name: "The week’s posts" });
  await posts.getByRole("button", { name: "Post your photo" }).click();
  await posts.locator('input[type="file"]').setInputFiles(file);
  await expect(
    posts.getByRole("img", { name: "Your chosen photo" }),
  ).toBeVisible();
  await posts.getByLabel("Say something (optional)").fill(caption);
  await posts.getByRole("button", { name: "Post", exact: true }).click();
}
/** Posts straight to the app as the signed-in person, the way the post form does. */
export async function postDirect(
  token: string | null,
  fields: { id?: string; weekId: string; caption?: string },
  photo: { bytes: Buffer; type: string; name?: string },
) {
  const form = new FormData();
  form.set("id", fields.id ?? crypto.randomUUID());
  form.set("weekId", fields.weekId);
  form.set("caption", fields.caption ?? "");
  form.set(
    "photo",
    new File([new Uint8Array(photo.bytes)], photo.name ?? "photo.jpg", {
      type: photo.type,
    }),
  );
  const response = await fetch(api + "/challenge/posts", {
    method: "POST",
    body: form,
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
  return {
    status: response.status,
    body: await response.json().catch(() => null),
  };
}
