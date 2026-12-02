import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import windowsillPost from "../supabase/demo/course-windowsill-post.json" with { type: "json" };

const root = fileURLToPath(new URL("..", import.meta.url));
const project = "chilli-public-course";
const lock = join(tmpdir(), project + ".lock");
export const origin = "http://127.0.0.1:21925";
const database = "http://127.0.0.1:21921";
const fixturePath = new URL("../.local/course-accounts.json", import.meta.url);
const secretNames = [
  "CHILLI_STRIPE_TEST_SECRET_KEY",
  "CHILLI_STRIPE_TEST_WEBHOOK_SECRET",
  "CHILLI_STRIPE_TEST_PRICE_ID",
];
const quiet = { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" };
const toolEnv = Object.fromEntries(
  ["PATH", "HOME", "TMPDIR", "DOCKER_HOST", "DOCKER_CONTEXT", "PNPM_HOME"]
    .filter((name) => process.env[name])
    .map((name) => [name, process.env[name]]),
);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function run(command, args, options = {}) {
  return execFileSync(command, args, { ...quiet, env: toolEnv, ...options });
}

function ok(result, operation) {
  if (result.error)
    throw new Error(
      operation +
        " failed (" +
        (result.error.code ?? result.error.status ?? "local error") +
        ").",
    );
  return result.data;
}

async function seed(admin, cwd, week) {
  const paid = new Set(["nadia", "tom", "megan", "jo"]);
  const names = {
    priya: "Priya",
    nadia: "Nadia S.",
    tom: week >= 16 ? windowsillPost.author : "Tom H.",
    megan: "Megan R.",
    jo: "Jo",
    dee: "Dee",
    sam: "Sam",
    aisha: "Aisha K.",
  };
  const accounts = {};
  for (const [key, name] of Object.entries(names)) {
    const email = key + "@example.test";
    const password = randomBytes(24).toString("base64url");
    const { user } = ok(
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      }),
      "Create local account",
    );
    accounts[key] = { id: user.id, email, password };
    ok(
      await admin.from("profiles").insert({ id: user.id, display_name: name }),
      "Name local account",
    );
    if (week === 16 && (paid.has(key) || key === "priya"))
      ok(
        await admin
          .from("members")
          .insert({ member_id: user.id, is_practice: true }),
        "Seed legacy practice member",
      );
    if (week >= 17 && key === "priya")
      ok(await admin.from("founders").insert({ email }), "Seed local owner");
    if (week >= 17 && paid.has(key)) {
      const attempt = ok(
        await admin.rpc("open_stripe_checkout", {
          person: user.id,
          chosen_price: "price_CourseFixture",
        }),
        "Create local paid fixture",
      );
      ok(
        await admin.rpc("apply_stripe_checkout_event", {
          event_id: "evt_fixture_" + key,
          attempt_id: attempt,
          chosen_price: "price_CourseFixture",
          subscription_id: "sub_fixture_" + key,
          closes: false,
          invoice_id: "in_fixture_" + key,
          starts: new Date(Date.now() - 86400000).toISOString(),
          ends: new Date(Date.now() + 28 * 86400000).toISOString(),
          was_refunded: false,
        }),
        "Seed test paid period",
      );
    }
  }
  if (week >= 16) {
    const weeks = ok(
      await admin.from("weeks").select("id").eq("number", 1).single(),
      "Read local week",
    );
    const photo = await readFile(
      join(cwd, "apps/web/public/photos/tom-windowsill.jpg"),
    );
    const people = [
      [
        "tom",
        windowsillPost.caption,
        photo,
        "image/jpeg",
      ],
    ];
    if (week >= 17) {
      const nadiaPhoto = await readFile(
        join(cwd, "apps/web/public/photos/windowsill-row.jpg"),
      );
      people.push([
        "nadia",
        "Kitchen windowsill’s cleared.",
        nadiaPhoto,
        "image/jpeg",
      ]);
    }
    for (const [key, caption, image, type] of people) {
      const id = randomUUID();
      const photoPath = [weeks.id, accounts[key].id, id].join("/");
      ok(
        await admin.storage
          .from("challenge-photos")
          .upload(photoPath, image, { contentType: type }),
        "Seed local photo",
      );
      ok(
        await admin.from("challenge_posts").insert({
          id,
          week_id: weeks.id,
          author_id: accounts[key].id,
          caption,
          photo_path: photoPath,
          photo_type: type,
        }),
        "Seed local post",
      );
    }
  }
  return accounts;
}

export async function openCourse(tag, { stripe = false, source = false } = {}) {
  const match = /^week-(1[3-9]|2[01])$/.exec(tag);
  if (!match) throw new Error("Choose a branch from week-13 through week-21.");
  await mkdir(lock, { mode: 0o700 }).catch(() => {
    throw new Error(
      "The Chilli course runner already has a local stack or lock.",
    );
  });
  let cwd;
  let dockerOwned = false;
  let fixtureWritten = false;
  let worker;
  let stop;
  const close = () =>
    (stop ??= (async () => {
      if (worker && worker.exitCode === null) {
        try {
          process.kill(-worker.pid, "SIGTERM");
        } catch {}
        for (
          let attempt = 0;
          attempt < 30 &&
          worker.exitCode === null &&
          worker.signalCode === null;
          attempt++
        )
          await delay(100);
        if (worker.exitCode === null && worker.signalCode === null) {
          try {
            process.kill(-worker.pid, "SIGKILL");
          } catch {}
        }
      }
      if (dockerOwned)
        run("supabase", ["stop", "--project-id", project, "--no-backup"], {
          cwd,
        });
      if (cwd) await rm(cwd, { recursive: true, force: true });
      if (fixtureWritten) await rm(fixturePath, { force: true });
      await rm(lock, { recursive: true, force: true });
      process.removeListener("SIGINT", interrupted);
      process.removeListener("SIGTERM", interrupted);
    })());
  const interrupted = () => {
    void close().finally(() => process.exit(130));
  };
  process.on("SIGINT", interrupted);
  process.on("SIGTERM", interrupted);
  let stage = "check local resources";
  try {
    const available = Number(
      run("memory_pressure", ["-Q"]).match(/free percentage: (\d+)%/)?.[1],
    );
    if (!Number.isFinite(available) || available < 20)
      throw new Error(
        "The Mac needs at least 20% available memory for this run.",
      );
    const containers = run("docker", [
      "ps",
      "-a",
      "--format",
      "{{.Names}}",
    ]).split("\n");
    if (containers.some((name) => name.endsWith("_" + project)))
      throw new Error("The Chilli course project already has containers.");
    try {
      run("lsof", ["-nP", "-iTCP:21920-21925", "-sTCP:LISTEN"]);
      throw new Error("One of the Chilli course ports is in use.");
    } catch (error) {
      if (error.status !== 1) throw error;
    }
    cwd = await mkdtemp(join(tmpdir(), "chilli-course-"));
    stage = "prepare " + tag;
    if (source) {
      // Source review runs the current tracked tree with the requested week’s seed shape.
      run("git", ["checkout-index", "--all", "--prefix=" + cwd + "/"], {
        cwd: root,
      });
    } else {
      const localRef = "refs/heads/" + tag;
      const remoteRef = "refs/remotes/origin/" + tag;
      let snapshotRef = localRef;
      try {
        run("git", ["rev-parse", "--verify", "--quiet", localRef], { cwd: root });
      } catch {
        snapshotRef = remoteRef;
      }
      const archive = run("git", ["archive", snapshotRef], {
        cwd: root,
        encoding: "buffer",
        maxBuffer: 64 * 1024 * 1024,
      });
      run("tar", ["-xf", "-"], {
        cwd,
        input: archive,
        stdio: ["pipe", "pipe", "pipe"],
      });
    }
    const configPath = join(cwd, "supabase/config.toml");
    const config = await readFile(configPath, "utf8");
    await writeFile(
      configPath,
      config.replace(/^project_id = ".*"$/m, 'project_id = "' + project + '"'),
    );
    stage = "install the tag’s locked dependencies";
    run(
      "pnpm",
      ["install", "--frozen-lockfile", "--offline", "--reporter=silent"],
      { cwd },
    );
    stage = "build the tag’s browser bundle";
    run(
      "pnpm",
      ["exec", "vite", "build", "--config", "apps/web/vite.config.ts"],
      {
        cwd,
        env: {
          ...toolEnv,
          VITE_CHILLI_CAPTURE: process.env.VITE_CHILLI_CAPTURE ?? "",
          SUPABASE_TELEMETRY_DISABLED: "1",
        },
      },
    );
    stage = "start the dedicated Supabase project";
    dockerOwned = true;
    run("supabase", ["start", "--exclude", "imgproxy,supavisor"], { cwd });
    const status = JSON.parse(
      run("supabase", ["status", "-o", "json"], { cwd }),
    );
    if (status.API_URL !== database)
      throw new Error("Refusing a database outside the local course project.");
    const admin = createClient(database, status.SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    stage = "seed the example accounts";
    const accounts = await seed(admin, cwd, Number(match[1]));
    await mkdir(new URL("../.local/", import.meta.url), {
      mode: 0o700,
      recursive: true,
    });
    await writeFile(fixturePath, JSON.stringify(accounts), { mode: 0o600 });
    fixtureWritten = true;
    await chmod(fixturePath, 0o600);
    stage = "start the loopback Worker";
    const workerEnv = {
      ...toolEnv,
      CI: "true",
      WRANGLER_SEND_METRICS: "false",
      CLOUDFLARE_INCLUDE_PROCESS_ENV: "true",
      CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: "true",
      SUPABASE_PUBLISHABLE_KEY: status.ANON_KEY,
    };
    if (stripe) {
      for (const name of secretNames) {
        if (!process.env[name])
          throw new Error("Missing Chilli Keychain entry " + name);
        workerEnv[name] = process.env[name];
      }
      if (!/^(sk|rk)_test_/.test(workerEnv.CHILLI_STRIPE_TEST_SECRET_KEY))
        throw new Error("Chilli Checkout requires a Stripe test key.");
      workerEnv.CHILLI_STRIPE_DATABASE_KEY = status.SERVICE_ROLE_KEY;
    }
    worker = spawn(
      "pnpm",
      [
        "exec",
        "wrangler",
        "dev",
        "--local",
        "--ip",
        "127.0.0.1",
        "--port",
        "21925",
      ],
      {
        cwd,
        env: workerEnv,
        detached: true,
        stdio: "ignore",
      },
    );
    for (let attempt = 0; attempt < 100; attempt++) {
      if (worker.exitCode !== null) break;
      try {
        const response = await fetch(origin + "/api/ready", {
          signal: AbortSignal.timeout(1000),
        });
        if (response.ok) {
          const publicResponse = await fetch(origin + "/api/config");
          const publicConfig = await publicResponse.json();
          if (
            publicConfig.local &&
            publicConfig.url === database &&
            publicConfig.publishableKey === status.ANON_KEY
          )
            return {
              close,
              accounts,
              admin,
              publicKey: status.ANON_KEY,
              localDatabaseKey: status.SERVICE_ROLE_KEY,
              database,
              cwd,
            };
        }
      } catch {}
      await delay(200);
    }
    throw new Error("The Worker did not become ready with the local database.");
  } catch (error) {
    await close();
    // Shell tools can include credentials in stdout or stderr. Keep those buffers private.
    if (error.status != null)
      throw new Error("Could not " + stage + " (exit " + error.status + ").");
    throw error;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await openCourse(process.argv[2], {
    stripe: process.argv.includes("--stripe-test"),
  });
  console.log(
    origin +
      " is ready. Paste a practice login from .local/course-accounts.json. Press Ctrl+C to stop.",
  );
}
