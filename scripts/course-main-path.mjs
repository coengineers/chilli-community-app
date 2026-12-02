import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openCourse } from "./course-local.mjs";
import {
  expect,
  heading,
  launch,
  localContext,
  origin,
  setTick,
  signIn,
  tick,
} from "./course-browser.mjs";

const output = process.argv[2];
if (output) process.env.VITE_CHILLI_CAPTURE = "1";
const stack = await openCourse("week-18");
let browser, context, temporary;
let stage = "sign in";
const caption = "Morning sun until about ten, then shade.";
try {
  if (output) {
    await mkdir(output, { recursive: true });
    temporary = await mkdtemp(join(tmpdir(), "chilli-playwright-video-"));
  }
  browser = await launch();
  context = await localContext(
    browser,
    390,
    temporary
      ? {
          viewport: { width: 390, height: 844 },
          recordVideo: { dir: temporary, size: { width: 390, height: 844 } },
        }
      : {},
  );
  const page = await context.newPage();
  const video = page.video();
  const hold = async () => {
    if (video) await page.waitForTimeout(1100);
  };

  await page.goto(origin);
  await heading(page, "Welcome back.").waitFor();
  await hold();
  await signIn(page, stack, "nadia");
  await heading(page, "One clear thing to do this week.").waitFor();
  await hold();

  stage = "open the weekly recipe, video and job";
  await page.getByRole("link", { name: "Open This week", exact: true }).click();
  await heading(page, "You need").waitFor();
  await page.locator("#the-recipe").evaluate((el) => el.scrollIntoView());
  await hold();
  await page.locator("#the-video").evaluate((el) => el.scrollIntoView());
  const player = page.locator("video");
  await player.locator("source").first().waitFor({ state: "attached" });
  await player.evaluate((el) => {
    el.muted = true;
    return el.play();
  });
  await expect
    .poll(() => player.evaluate((el) => el.currentTime))
    .toBeGreaterThan(0);
  await hold();
  await player.evaluate((el) => el.pause());
  await page.locator(".post-job").scrollIntoViewIfNeeded();
  await hold();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);

  stage = "save the recipe tick and share a windowsill photo";
  await setTick(page, "recipe");
  await hold();
  await page.getByRole("button", { name: "Post my windowsill photo" }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles(
      join(stack.cwd, "apps/web/public/photos/tom-windowsill.jpg"),
    );
  await page
    .getByRole("textbox", { name: "What does the light do?" })
    .fill(caption);
  await hold();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByText(caption, { exact: true })).toBeVisible();
  await hold();

  stage = "reload and verify the tick and post";
  await page.reload();
  await expect(tick(page, "recipe")).toBeChecked();
  await tick(page, "recipe").scrollIntoViewIfNeeded();
  await hold();
  const post = page.getByText(caption, { exact: true });
  await expect(post).toBeVisible();
  await post.scrollIntoViewIfNeeded();
  await hold();
  await context.close();
  context = undefined;

  if (video) {
    stage = "encode the recording";
    const input = await video.path();
    for (const [extension, codec, extra] of [
      ["webm", "libvpx-vp9", ["-crf", "29", "-b:v", "0"]],
      [
        "mp4",
        "libx264",
        ["-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart"],
      ],
    ]) {
      const file = join(temporary, "browser-test." + extension);
      execFileSync(
        "ffmpeg",
        [
          "-v",
          "error",
          "-y",
          "-i",
          input,
          "-vf",
          "setpts=1.5*PTS",
          "-r",
          "25",
          "-an",
          "-c:v",
          codec,
          ...extra,
          file,
        ],
        { stdio: "pipe" },
      );
      await rename(file, join(output, "browser-test." + extension));
    }
  }
  console.log(
    "PASS Week 18 main path: 390 px Chrome, recipe and playable video, job, saved tick and photo after reload.",
  );
} catch (error) {
  console.error("FAIL Week 18 main path: " + stage + " (" + error.name + ").");
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser?.close();
  await stack.close();
  if (temporary) await rm(temporary, { recursive: true, force: true });
}
