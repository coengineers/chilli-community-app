// Helpers for the user test pack (week 18). Local practice people, practice sales and practice content only.
// Every test character is made up for testing; nothing here is a real member, sale or photo.
import { mkdirSync } from "node:fs";
import { expect, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  admin,
  removePostsBy,
  testPhoto,
  type Login,
} from "./challenge-helpers";
import {
  connectPractice,
  practiceFounder,
  practiceSale,
  removeAccount,
  removeMemberships,
  sendToApp,
} from "./gumroad-helpers";
import { randomBytes } from "node:crypto";
/** Words from the base app's own guide that a Chilli member should never meet. */
export const baseAppWords =
  /business app|your business|business plan|product brief|during Ship|with Claude|tell Claude|your workspace|starting point|course support|Base app/i;
/** The screen size in the pack's words, for screenshot names. */
export function size(info: TestInfo) {
  return info.project.name === "uat-phone" ? "390" : "1440";
}
/** A screenshot at a "what should happen", when UAT_SHOTS names a folder. Passwords are masked. */
export async function see(page: Page, info: TestInfo, name: string) {
  const folder = process.env.UAT_SHOTS;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForTimeout(250);
  await page.screenshot({
    path: folder + "/" + name + "-" + size(info) + ".png",
    mask: [page.locator('input[type="password"]')],
    maskColor: "#e9e7e1",
  });
}
/** The accessibility scan every page in the pack gets. */
export async function accessible(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect
    .soft(
      violations.map((v) => v.id + ": " + v.help),
      "Accessibility scan of " + where,
    )
    .toEqual([]);
}
/** Nothing on the page scrolls sideways. */
export async function fits(page: Page, where: string) {
  const width = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect
    .soft(width.content, "No sideways scrolling on " + where)
    .toBeLessThanOrEqual(width.viewport);
}
/** The words on the page speak to a Chilli member, not to someone building an app. */
export async function membersWords(page: Page, where: string) {
  const text = await page.locator("body").innerText();
  expect
    .soft(text.match(baseAppWords)?.[0] ?? "", "Base app words on " + where)
    .toBe("");
}
/** One pack run's practice set-up: a test founder, a connected practice product, and paid test members. */
export async function packSetUp(info: TestInfo) {
  const founder = await practiceFounder();
  const product = "practice-uat-" + info.project.name + "-" + Date.now();
  const key = await connectPractice(founder.login, product);
  const people: { email: string; id: string }[] = [];
  /** A test member let in by a practice Gumroad sale (not the practice list), signed in with a password here. */
  async function paidMember(name: string) {
    const login: Login = {
      email:
        "uat-" +
        name.toLowerCase().replace(/\W+/g, "-") +
        "-" +
        info.project.name +
        "-" +
        Date.now() +
        "@example.test",
      password: randomBytes(24).toString("base64url"),
    };
    const created = await admin().auth.admin.createUser({
      ...login,
      email_confirm: true,
    });
    const id = created.data.user!.id;
    await admin().from("profiles").upsert({ id, display_name: name });
    const sale = practiceSale(product, login.email);
    expect(await sendToApp(key, sale)).toBe(200);
    people.push({ email: login.email, id });
    return { login, id, name, sale };
  }
  /** Someone signed in who has bought nothing. */
  async function notPaid(name: string) {
    const login: Login = {
      email:
        "uat-" +
        name.toLowerCase().replace(/\W+/g, "-") +
        "-" +
        info.project.name +
        "-" +
        Date.now() +
        "@example.test",
      password: randomBytes(24).toString("base64url"),
    };
    const created = await admin().auth.admin.createUser({
      ...login,
      email_confirm: true,
    });
    const id = created.data.user!.id;
    await admin().from("profiles").upsert({ id, display_name: name });
    people.push({ email: login.email, id });
    return { login, id, name };
  }
  async function tidy(...extraEmails: string[]) {
    for (const person of people) {
      await removePostsBy(person.id);
      await removeMemberships(person.email);
      await admin().auth.admin.deleteUser(person.id);
    }
    for (const email of extraEmails) {
      await removeMemberships(email);
      await removeAccount(email);
    }
    await founder.remove();
  }
  return { founder, product, key, paidMember, notPaid, tidy };
}
/** Signs in with a password on this computer's copy (the test address uses a sign-in link). */
export async function signInWithPassword(page: Page, login: Login) {
  await page.goto("/");
  await page.getByLabel("Email address").fill(login.email);
  await page.getByLabel("Password", { exact: true }).fill(login.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  // Home for a member or the founder; the membership-not-active page for anyone else.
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
  ).toBeVisible({ timeout: 15000 });
}
/** A local date and time for the form, minutes from now, in the browser's own time zone. */
export async function inMinutes(page: Page, minutes: number) {
  return page.evaluate((m) => {
    const d = new Date(Date.now() + m * 60000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return (
      d.getFullYear() +
      "-" +
      pad(d.getMonth() + 1) +
      "-" +
      pad(d.getDate()) +
      "T" +
      pad(d.getHours()) +
      ":" +
      pad(d.getMinutes())
    );
  }, minutes);
}
/** Fills Priya's Add next week form with a practice week. */
export async function fillWeek(
  page: Page,
  title: string,
  opens: string | null,
  video = "/weeks/practice-video.mp4",
) {
  await page
    .getByRole("group", { name: "The recipe" })
    .getByLabel("Title", { exact: true })
    .fill(title);
  await page
    .getByLabel("A short line under the title")
    .fill("A practice recipe for the user test pack.");
  await page.getByLabel("The photo", { exact: true }).setInputFiles(testPhoto);
  await expect(
    page.getByRole("img", { name: "The recipe photo you chose" }),
  ).toBeVisible();
  await page
    .getByLabel("What the photo shows")
    .fill("A practice test photo of a windowsill.");
  await page.getByLabel("Time", { exact: true }).fill("15 minutes");
  await page.getByLabel("Makes", { exact: true }).fill("2 plates");
  await page
    .getByLabel("Ingredients")
    .fill("2 practice eggs\n1 teaspoon of chilli oil");
  await page
    .getByLabel("Method")
    .fill("Fry the eggs.\nSpoon the chilli oil over them.");
  const videoGroup = page.getByRole("group", { name: "The video" });
  await videoGroup.getByLabel("Title", { exact: true }).fill("Practice video");
  await page.getByLabel("How long it is").fill("30 seconds");
  await page.getByLabel("The video’s address").fill(video);
  await page
    .getByLabel("Captions file")
    .setInputFiles("apps/web/public/weeks/practice-video.vtt");
  await page
    .getByRole("group", { name: "The challenge post" })
    .getByLabel("Title", { exact: true })
    .fill("Practice: show your plate");
  await page
    .getByLabel("The week’s job")
    .fill("A practice job for the user test pack.");
  if (opens) await page.getByLabel("Opens on").fill(opens);
}
/** Removes practice weeks with this recipe title, with their photos. */
export async function removeWeeksTitled(title: string) {
  const db = admin();
  const { data } = await db
    .from("weeks")
    .select("id")
    .eq("recipe->>title", title);
  for (const week of data ?? []) {
    await db.storage.from("week-photos").remove([week.id + "/recipe"]);
    await db.from("weeks").delete().eq("id", week.id);
  }
}
