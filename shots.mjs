import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { openCourse } from "./scripts/course-local.mjs";
import windowsillPost from "./supabase/demo/course-windowsill-post.json" with { type: "json" };
import {
  expect,
  heading,
  launch,
  localContext,
  origin,
  setTick,
  signIn,
  signOut,
  tick,
} from "./scripts/course-browser.mjs";

const tag = process.argv[2];
const week = Number(tag?.slice(5));
const output = join(
  process.env.CHILLI_SHOTS_DIR ??
    ".local/course-shots",
  tag,
);
process.env.VITE_CHILLI_CAPTURE = "1";

const homeHeading = "One clear thing to do this week.";
const lockedHeading = "Your Chilli membership isn’t active yet.";
const endedHeading = "Your Chilli membership has ended.";
const caption = "Morning sun until about ten, then shade.";
const forbidden =
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\b(?:illustrative|simulated|practice|made[ -]up|draft content|local preview|test photo)\b/i;

async function save(page, label, width, { fullPage = false, target } = {}) {
  if (target) {
    await target.waitFor();
    await target.evaluate((el) => {
      window.scrollTo({
        top: el.getBoundingClientRect().top + scrollY - 70,
        behavior: "instant",
      });
    });
  }
  await page.mouse.move(width - 1, 0);
  await page.evaluate(async (full) => {
    document.activeElement?.blur?.();
    for (const el of document.querySelectorAll('input[type="email"]'))
      el.removeAttribute("placeholder");
    await document.fonts.ready;
    const images = Array.from(document.images).filter((img) => {
      const rect = img.getBoundingClientRect();
      return (
        rect.width &&
        rect.height &&
        (full || (rect.bottom > 0 && rect.top < innerHeight))
      );
    });
    await Promise.all(
      images.map(async (img) => {
        img.loading = "eager";
        await img.decode();
      }),
    );
  }, fullPage);
  const visibleText = await page.evaluate((full) => {
    const parts = new Map();
    const normalize = (text) => text.replace(/\s+/g, " ").trim();
    const visible = (rect) =>
      rect.width > 0 &&
      rect.height > 0 &&
      rect.right > 0 &&
      rect.left < innerWidth &&
      (full
        ? rect.bottom + scrollY > 0
        : rect.bottom > 0 && rect.top < innerHeight);
    function append(key, piece) {
      const previous = parts.get(key) ?? "";
      const space =
        /[0-9A-Za-z.!?]$/.test(previous) && /^[0-9A-Za-z]/.test(piece)
          ? " "
          : "";
      parts.set(key, previous + space + piece);
    }
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
      if (
        !el.checkVisibility({
          checkOpacity: true,
          checkVisibilityCSS: true,
          contentVisibilityAuto: true,
        }) &&
        getComputedStyle(el).display !== "contents"
      )
        continue;
      if (node.nodeType === Node.TEXT_NODE) {
        if (!normalize(node.textContent)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const topbar = document.querySelector(".topbar");
        const cover =
          !full && topbar && !topbar.contains(el)
            ? topbar.getBoundingClientRect()
            : undefined;
        if (
          [...range.getClientRects()].some(
            (rect) =>
              visible(rect) &&
              (!cover || rect.bottom > cover.bottom || rect.top < cover.top),
          )
        ) {
          const line =
            el.closest(
              "h1,h2,h3,h4,h5,p,li,button,a,label,strong,dt,dd,blockquote,.tick-text,.tick-state",
            ) ?? el;
          append(line, node.textContent);
        }
      } else if (visible(el.getBoundingClientRect())) {
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
          append(el, el.value || el.placeholder || "");
        if (el.matches("img.brand-logo, .wordmark svg[aria-label]"))
          append(
            el,
            el.getAttribute("alt") ||
              el.getAttribute("aria-label") ||
              "Chilli Community",
          );
      }
    }
    return [...parts.values()].map(normalize).filter(Boolean);
  }, fullPage);
  if (visibleText.some((text) => text !== windowsillPost.author && forbidden.test(text)))
    throw new Error("Restricted text in " + label + ".");
  if (
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  )
    throw new Error("Horizontal overflow in " + label + ".");
  const name = label + "-" + width + "@2x";
  await page.screenshot({
    path: join(output, name + ".png"),
    fullPage,
    animations: "disabled",
    caret: "hide",
  });
  await writeFile(
    join(output, name + ".json"),
    JSON.stringify(
      {
        image: name + ".png",
        width,
        deviceScaleFactor: 2,
        visibleText,
      },
      null,
      2,
    ) + "\n",
  );
}

async function go(page, path = "/") {
  await page.goto(origin + path);
}
async function notActive(page) {
  await heading(page, lockedHeading).waitFor();
  const card = page.locator(".not-active");
  const link = await card
    .getByRole("link", { name: "View membership" })
    .boundingBox();
  const button = await card
    .getByRole("button", { name: "Sign out" })
    .boundingBox();
  const gap = Math.max(
    button.x - link.x - link.width,
    button.y - link.y - link.height,
  );
  expect(gap).toBeGreaterThanOrEqual(8);
  return gap;
}
async function createPost(page, stack) {
  await page.getByRole("button", { name: "Post my windowsill photo" }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles(
      join(stack.cwd, "apps/web/public/photos/tom-windowsill.jpg"),
    );
  await page
    .getByRole("textbox", { name: "What does the light do?" })
    .fill(caption);
}
const landingPreview = async (stack) => {
  const temporary = await mkdtemp(join(tmpdir(), "chilli-landing-"));
  const path = join(temporary, "index.html");
  const original = await readFile(process.env.CHILLI_LANDING_HTML, "utf8");
  const fonts = await Promise.all(
    [
      ["Inter", "Inter-Variable.woff2"],
      ["Space Grotesk", "SpaceGrotesk-Variable.woff2"],
    ].map(async ([family, file]) => {
      const font = await readFile(
        join(stack.cwd, "apps/web/public/fonts", file),
      );
      return (
        '@font-face{font-family:"' +
        family +
        '";font-weight:300 900;src:url(data:font/woff2;base64,' +
        font.toString("base64") +
        ") format('woff2')}"
      );
    }),
  );
  await writeFile(
    path,
    original
      .replace(/<link[^>]+https:\/\/fonts\.[^>]+>/g, "")
      .replace(/<figcaption\b[^>]*>[^<]*Illustrative[^<]*<\/figcaption>/gi, "")
      .replace(/placeholder="[^"]+@[^"]+"/gi, "")
      .replace("</head>", "<style>" + fonts.join("") + "</style></head>"),
  );
  return { temporary, url: pathToFileURL(path).href };
};
async function setEnded(stack, actor) {
  const { data: attempt, error } = await stack.admin.rpc(
    "open_stripe_checkout",
    {
      person: stack.accounts[actor].id,
      chosen_price: "price_CourseFixture",
    },
  );
  if (error || !attempt)
    throw new Error("Local membership fixture was unavailable.");
  const day = 86400000;
  const { error: applied } = await stack.admin.rpc(
    "apply_stripe_checkout_event",
    {
      event_id: "evt_course_ended_" + actor,
      attempt_id: attempt,
      chosen_price: "price_CourseFixture",
      subscription_id: "sub_course_ended_" + actor,
      closes: true,
      invoice_id: "in_course_ended_" + actor,
      starts: new Date(Date.now() - day * 32).toISOString(),
      ends: new Date(Date.now() - day).toISOString(),
      was_refunded: false,
    },
  );
  if (applied) throw new Error("Local membership fixture failed.");
}
async function setPaid(stack, actor, width) {
  const { data: attempt, error } = await stack.admin.rpc(
    "open_stripe_checkout",
    {
      person: stack.accounts[actor].id,
      chosen_price: "price_CourseFixture",
    },
  );
  if (error || !attempt)
    throw new Error("Local membership fixture was unavailable.");
  const { error: applied } = await stack.admin.rpc(
    "apply_stripe_checkout_event",
    {
      event_id: "evt_course_paid_" + width,
      attempt_id: attempt,
      chosen_price: "price_CourseFixture",
      subscription_id: "sub_course_paid_" + width,
      closes: false,
      invoice_id: "in_course_paid_" + width,
      starts: new Date(Date.now() - 86400000).toISOString(),
      ends: new Date(Date.now() + 86400000).toISOString(),
      was_refunded: false,
    },
  );
  if (applied) throw new Error("Local membership fixture failed.");
}
async function cleanActivity(stack) {
  const { error } = await stack.admin
    .from("ticks")
    .delete()
    .eq("member_id", stack.accounts.nadia.id);
  if (error) throw new Error("Could not reset local fixture progress.");
  if (week === 18) {
    const { error: removePost } = await stack.admin
      .from("challenge_posts")
      .delete()
      .eq("caption", caption);
    if (removePost) throw new Error("Could not reset the local test post.");
  }
}

const course = await openCourse(tag);
let browser, landing;
let step = "starting browser";
try {
  await mkdir(output, { recursive: true });
  browser = await launch();
  if (week === 19 && process.env.CHILLI_LANDING_HTML) landing = await landingPreview(course);
  if (week === 17) await setEnded(course, "aisha");
  for (const width of [1280, 390]) {
    const context = await localContext(browser, width);
    try {
      const page = await context.newPage();
      const shot = (name, options) => {
        step = name + " at " + width;
        return save(page, name, width, options);
      };
      await go(page);
      await heading(page, "Welcome back.").waitFor();
      await shot("01-sign-in");
      await signIn(page, course, "nadia");
      await heading(page, homeHeading).waitFor();
      if (week >= 15)
        await page.getByText("0 of 3 done", { exact: true }).first().waitFor();
      await shot("02-home");
      await go(page, "/account");
      await expect(page.locator("#display-name")).toHaveValue("Nadia S.");
      await shot("03-my-account");
      if (week >= 15) {
        await go(page, "/this-week");
        await heading(page, "You need").waitFor();
        await shot("04-this-week");
      }
      if (week === 15 || week === 18) {
        await go(page, "/recipes");
        await heading(page, "You need").waitFor();
        await shot("05-recipe", { fullPage: true });
        await go(page, "/videos");
        await heading(page, "Making simple chilli oil").waitFor();
        await page
          .locator("video")
          .locator("source")
          .first()
          .waitFor({ state: "attached" });
        await shot("06-video");
        await go(page, "/this-week");
        await heading(page, "Show your windowsill").waitFor();
        await expect(tick(page, "job")).not.toBeChecked();
        await shot("07-job-unticked", { target: page.locator("#the-job") });
        await setTick(page, "job");
        await shot("08-job-ticked", { target: page.locator("#the-job") });
        await setTick(page, "recipe");
        await setTick(page, "video");
        await go(page);
        await page.getByText("3 of 3 done", { exact: true }).waitFor();
        await shot("09-three-of-three", {
          target: page.locator(".home-week,.week-hero").first(),
        });
        await page.reload();
        await page.getByText("3 of 3 done", { exact: true }).waitFor();
        await shot("10-after-reload", {
          target: page.locator(".home-week,.week-hero").first(),
        });
      }
      if (week === 16 || week === 18) {
        await go(page, "/community");
        const post = page.getByRole("listitem", { name: "Post by " + windowsillPost.author });
        await post.getByText(windowsillPost.caption, { exact: true }).waitFor();
        await createPost(page, course);
        await shot("11-post-form", { target: page.locator(".post-form") });
        if (week === 18) {
          await page.getByRole("button", { name: "Post", exact: true }).click();
          const posted = page.getByText(caption, { exact: true });
          await expect(posted).toBeVisible();
          await shot("12-photo-posted", {
            target: posted.locator("xpath=ancestor::li[1]"),
          });
          await page.reload();
          await expect(posted).toBeVisible();
          await shot("13-photo-after-reload", {
            target: posted.locator("xpath=ancestor::li[1]"),
          });
        } else {
          await page
            .locator(".post-form")
            .getByRole("button", { name: "Cancel" })
            .click();
          await shot("12-posts-tom", { target: post });
          await go(page, "/this-week");
          for (const name of ["recipe", "video", "job"])
            await setTick(page, name);
          await signOut(page);
          await shot("13-signed-out");
          await signIn(page, course, "megan");
          await heading(page, "You need").waitFor();
          expect(await page.getByRole("checkbox").count()).toBe(3);
          expect(
            await page.locator("input[type=checkbox]:checked").count(),
          ).toBe(0);
          await post.waitFor();
          expect(
            await post.getByRole("button", { name: /remove/i }).count(),
          ).toBe(0);
          await post.locator("img").waitFor();
          await shot("14-second-member-no-ticks", { fullPage: true });
          const chilli = post.getByRole("button", {
            name: "Chilli",
            exact: true,
          });
          await chilli.click();
          await expect(
            post.getByText("1 chilli · You gave a chilli", { exact: true }),
          ).toBeVisible();
          await shot("15-second-member-gives-chilli", { target: post });
          await page.reload();
          await expect(
            post.getByText("1 chilli · You gave a chilli", { exact: true }),
          ).toBeVisible();
          await shot("16-chilli-after-reload", { target: post });
          await chilli.click();
          await expect(
            post.getByText("0 chillies", { exact: true }),
          ).toBeVisible();
          await shot("17-chilli-removed", { target: post });
        }
      }
      if (week === 17) {
        await shot("05-paid-this-week", {
          target: page.locator(".week-hero-body"),
        });
        await signOut(page);
        await go(page, "/this-week");
        const actor = width === 390 ? "sam" : "dee";
        await signIn(page, course, actor);
        await notActive(page);
        await shot("06-locked");
        await page
          .locator(".not-active")
          .getByRole("link", { name: "View membership" })
          .click();
        await heading(page, "Founding price").waitFor();
        await shot("07-membership-before-paying");
        await page.getByRole("link", { name: "Continue" }).click();
        await page
          .getByRole("button", { name: "Open Stripe test Checkout" })
          .waitFor();
        await shot("08-open-stripe-test-checkout");
        await go(page, "/membership?checkout=returned");
        await page
          .getByText("Waiting for payment confirmation.", { exact: true })
          .waitFor();
        await shot("09-return-awaiting-payment");
        await go(page, "/membership?checkout=cancelled");
        await page
          .getByText("Checkout was cancelled.", { exact: true })
          .waitFor();
        await shot("10-checkout-cancelled");
        await setPaid(course, actor, width);
        await go(page, "/membership?checkout=returned");
        await page.getByText("Payment received.", { exact: true }).waitFor();
        await shot("11-membership-after-payment");
        await signOut(page);
        await go(page, "/this-week");
        await signIn(page, course, "aisha");
        await heading(page, endedHeading).waitFor();
        await shot("12-membership-ended");
        await page
          .locator(".not-active")
          .getByRole("link", { name: "View membership" })
          .click();
        await page.getByText(endedHeading, { exact: true }).waitFor();
        await shot("13-membership-after-cancellation");
      }
      if (week === 19 && landing) {
        await page.goto(landing.url);
        await shot("05-landing-page", { fullPage: true });
        await shot("06-landing-hero");
        const price = heading(page, "A founding price, held while you stay");
        await shot("07-landing-price", { target: price });
        await page
          .getByRole("link", { name: "Ask for a founding place", exact: true })
          .click();
        await shot("08-landing-ask", {
          target: heading(page, "Tell Priya you'd like one"),
        });
      }
      if (week === 20) {
        await go(page, "/videos");
        const video = page.locator("video");
        await video.locator("source").first().waitFor({ state: "attached" });
        await video.evaluate((el) => {
          el.muted = true;
          return el.play();
        });
        await expect
          .poll(() => video.evaluate((el) => el.currentTime))
          .toBeGreaterThan(0);
        await video.evaluate((el) => el.pause());
        await shot("05-paid-video", { target: page.locator("#the-video") });
        await go(page, "/this-week");
        await setTick(page, "recipe");
        await page
          .getByRole("listitem", { name: "Post by Nadia S." })
          .locator("img")
          .waitFor();
        const documentId = await page.evaluate(() => performance.timeOrigin);
        await signOut(page);
        await signIn(page, course, "dee");
        const gap = await notActive(page);
        expect(await page.evaluate(() => performance.timeOrigin)).toBe(
          documentId,
        );
        expect(await page.getByRole("checkbox").count()).toBe(0);
        expect(
          await page
            .locator(
              "#main-content .post-card, #main-content video, #main-content img",
            )
            .count(),
        ).toBe(0);
        expect(await page.getByText(windowsillPost.caption).count()).toBe(0);
        await shot("06-account-switch-not-active");
        if (width === 390) {
          await writeFile(
            join(output, "account-switch.json"),
            JSON.stringify(
              {
                result: "pass",
                width,
                browser: "Chrome",
                samePage: true,
                paid: "Nadia S.",
                observedBefore: ["Recipe tick saved", "Nadia’s photo visible"],
                second: "Dee",
                observedAfter: [lockedHeading, "View membership", "Sign out"],
                gapCssPx: gap,
                observedCount: {
                  ticks: 0,
                  postCards: 0,
                  memberImages: 0,
                  videos: 0,
                },
              },
              null,
              2,
            ) + "\n",
          );
          console.log(
            "PASS Week 20 switch: same 390 px browser page, Nadia → signed out → Dee, no earlier member content.",
          );
        }
      }
      if (week === 21) {
        await signOut(page);
        await go(page, "/founder-area");
        await signIn(page, course, "priya");
        const invitations = page.locator("#pilot-invitations");
        await expect(invitations).toContainText("Six invited");
        await expect(invitations).toContainText("Four joined");
        await shot("05-pilot-invitations", { target: invitations });
        const firstCheckIn = page.locator("#pilot-first-check-in");
        await expect(firstCheckIn).toContainText("unmeasured");
        await shot("06-first-check-in", { target: firstCheckIn });
      }
      if (width === 1280 && [15, 16, 18, 20].includes(week))
        await cleanActivity(course);
    } finally {
      await context.close();
    }
  }
  console.log(tag + " captured at 1280 and 390 CSS px, both at 2×.");
} catch (error) {
  console.error(
    "Capture failed at " +
      step +
      " (" +
      error.name +
      "): " +
      error.message.split("\n")[0],
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (landing) await rm(landing.temporary, { recursive: true, force: true });
  await course.close();
}
