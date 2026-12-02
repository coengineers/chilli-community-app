import { createClient } from "@supabase/supabase-js";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { demoMessage, parseConfiguration } from "../../../packages/config/src";
import {
  challengeMessages,
  challengePostId,
  challengePostInput,
  weekDraftInput,
  weekMessages,
  fileName,
  maxFileBytes,
  mimeTypes,
  notOpenYet,
} from "../../../packages/contracts/src";
import { services, type Services } from "./composition";
import {
  databaseMatchesStripeMode,
  stripeMembership,
  stripeSettings,
  usesLiveStripe,
} from "./modules/members/infrastructure/stripe";
import { WeekProblem } from "./modules/weeks/application/publishing";
import { missingMessage } from "./modules/weeks/domain/publishing";
import { appRouter } from "./transport/router";
import { appVersion } from "./version";

const app = new Hono<{
  Bindings: Env;
  Variables: { requestId: string; services: Services };
}>();
app.use("*", secureHeaders());
// This is a members' app: search engines are never invited in.
app.use("*", async (c, next) => {
  await next();
  c.header("X-Robots-Tag", "noindex, nofollow");
});
app.get("/weeks/:name", (c) => {
  // Numeric URLs are reserved for the app's router. Bundled media is served below.
  if (/^\d+$/.test(c.req.param("name"))) return c.env.ASSETS.fetch(c.req.raw);
  return c.json({ error: "Not found." }, 404);
});
app.use("/api/*", async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set("requestId", requestId);
  c.header("X-Request-Id", requestId);
  c.header("Cache-Control", "no-store");
  const started = Date.now();
  await next();
  c.header("X-Request-Id", requestId);
  c.header("Cache-Control", "no-store");
  // Never record paths, bodies, identifiers, tokens or provider exception messages.
  console.log(
    JSON.stringify({
      event: "request",
      requestId,
      method: c.req.method,
      status: c.res.status,
      durationMs: Date.now() - started,
    }),
  );
});
// Liveness and the release number: answers even before the app has its database and settings,
// so anyone can see which release is live. It reveals nothing else.
app.get("/api/health", (c) => c.json({ status: "ok", version: appVersion }));
app.use(
  "/api/*",
  bodyLimit({
    maxSize: maxFileBytes,
    onError: (c) =>
      c.json({ error: "This file is too large. Choose one under 2 MB." }, 413),
  }),
);
app.use("/api/*", async (c, next) => {
  // No database or settings yet: say the app is not open, never that a connection failed.
  const config = (() => {
    try {
      return parseConfiguration(c.env);
    } catch {
      return null;
    }
  })();
  if (!config) return c.json(notOpenYet, 503);
  if (
    config.APP_ENV === "local" &&
    !["127.0.0.1", "localhost"].includes(new URL(c.req.url).hostname)
  ) {
    return c.json(
      { error: "Local configuration cannot serve a hosted application." },
      503,
    );
  }
  const origin = c.req.header("Origin");
  if (origin && origin !== config.APP_ORIGIN)
    return c.json({ error: "Origin not allowed." }, 403);
  if (config.APP_ENV !== "local" && !(await databaseMatchesStripeMode(config)))
    return c.json(notOpenYet, 503);
  await next();
});
app.get("/api/config", (c) => {
  const config = parseConfiguration(c.env);
  return c.json({
    url: config.SUPABASE_URL,
    publishableKey: config.SUPABASE_PUBLISHABLE_KEY,
    local: config.APP_ENV === "local",
    joining: config.JOINING,
    livePayments: usesLiveStripe(config),
    demo: Boolean(config.DEMO_EMAIL && config.DEMO_PASSWORD),
  });
});
app.post("/api/demo/session", async (c) => {
  const config = parseConfiguration(c.env);
  if (!config.DEMO_EMAIL || !config.DEMO_PASSWORD)
    return c.json({ error: "Not found." }, 404);
  const client = createClient(
    config.SUPABASE_URL,
    config.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) =>
          fetch(input, { ...init, signal: AbortSignal.timeout(5000) }),
      },
    },
  );
  const { data, error } = await client.auth.signInWithPassword({
    email: config.DEMO_EMAIL,
    password: config.DEMO_PASSWORD,
  });
  if (error || !data.session)
    return c.json({ error: "The demo could not open." }, 503);
  const permission = await client.rpc("my_demo");
  if (permission.error || permission.data !== true)
    return c.json({ error: "The demo could not open." }, 503);
  return c.json({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
});
app.get("/api/ready", async (c) => {
  const config = parseConfiguration(c.env);
  if (config.APP_ENV === "local" && !(await databaseMatchesStripeMode(config)))
    return c.json({ status: "unavailable" }, 503);
  try {
    const response = await fetch(config.SUPABASE_URL + "/auth/v1/health", {
      headers: { apikey: config.SUPABASE_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(3000),
    });
    return c.json(
      { status: response.ok ? "ok" : "unavailable" },
      response.ok ? 200 : 503,
    );
  } catch {
    return c.json({ status: "unavailable" }, 503);
  }
});
app.post("/api/stripe/webhook", async (c) => {
  const config = parseConfiguration(c.env);
  const settings = stripeSettings(config, c.env);
  if (!settings) return c.json({ error: "Not found." }, 404);
  const signature = c.req.header("Stripe-Signature");
  if (!signature || signature.length > 4096)
    return c.json({ error: "Invalid signature." }, 400);
  const raw = await c.req.text();
  if (raw.length > 262144) return c.json({ error: "Event is too large." }, 413);
  const valid = await stripeMembership(config, settings).receive(
    raw,
    signature,
  );
  return valid
    ? c.json({ received: true })
    : c.json({ error: "Invalid event." }, 400);
});
app.use("/api/*", async (c, next) => {
  const auth = c.req.header("Authorization");
  if (!auth?.startsWith("Bearer "))
    return c.json({ error: "Please sign in to continue." }, 401);
  try {
    c.set("services", await services(parseConfiguration(c.env), auth.slice(7)));
  } catch (error) {
    const unauthorised =
      error instanceof Error && error.message === "UNAUTHENTICATED";
    return c.json(
      {
        error: unauthorised
          ? "Your session has ended. Please sign in again."
          : "We cannot connect right now. Please try again.",
      },
      unauthorised ? 401 : 503,
    );
  }
  // The public demo: the shared member can look at everything and change nothing. The database
  // refuses the writes too (see the demo_read_only migration); this gives a clear answer first.
  if (
    c.get("services").demo &&
    !["GET", "HEAD", "OPTIONS"].includes(c.req.method)
  )
    return c.json({ error: demoMessage, demo: true }, 403, {
      "X-Demo-Refused": "1",
    });
  await next();
});
app.post("/api/stripe/checkout", async (c) => {
  const config = parseConfiguration(c.env);
  const settings = stripeSettings(config, c.env);
  if (!settings || (settings.livemode && config.JOINING === "closed"))
    return c.json({ error: "Stripe Checkout is unavailable." }, 503);
  const member = c.get("services");
  if (!member.emailConfirmed)
    return c.json({ error: "Confirm your email first." }, 403);
  if ((await member.members.access()).member)
    return c.json({ error: "Your membership is already active." }, 409);
  const url = await stripeMembership(config, settings).checkout(member.userId);
  return url
    ? c.json({ url }, 201)
    : c.json(
        {
          error:
            "There are no places available or you already have a subscription.",
        },
        409,
      );
});
app.all("/api/trpc/*", (c) =>
  fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext: () => ({ services: c.get("services") }),
  }),
);
app.get("/api/week-media/:name", async (c) => {
  if (!(await c.get("services").members.access()).member)
    return c.json({ error: "An active membership is required." }, 403);
  const name = c.req.param("name");
  if (!/^practice-[a-z0-9-]+\.(webp|webm|mp4|vtt)$/.test(name))
    return c.json({ error: "Not found." }, 404);
  const response = await c.env.ASSETS.fetch(
    new Request(new URL("/weeks/" + name, c.req.url)),
  );
  if (
    !response.ok ||
    response.headers.get("Content-Type")?.includes("text/html")
  )
    return c.json({ error: "Not found." }, 404);
  return response;
});
app.get("/api/files", async (c) =>
  c.json(await c.get("services").files.list()),
);
app.put("/api/files/:name", async (c) => {
  const name = fileName.parse(c.req.param("name"));
  const contentType = c.req.header("Content-Type") ?? "";
  if (!mimeTypes.includes(contentType))
    return c.json({ error: "Choose a PNG, JPG, WebP, PDF or text file." }, 415);
  await c
    .get("services")
    .files.upload(name, await c.req.arrayBuffer(), contentType);
  return c.json({ saved: true }, 201);
});
app.get("/api/files/:name", async (c) => {
  const name = fileName.parse(c.req.param("name"));
  const blob = await c.get("services").files.download(name);
  return new Response(blob, {
    headers: {
      "Content-Type": blob.type,
      "Content-Disposition": 'attachment; filename="' + name + '"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Request-Id": c.get("requestId"),
    },
  });
});
app.delete("/api/files/:name", async (c) => {
  await c.get("services").files.remove(fileName.parse(c.req.param("name")));
  return c.json({ removed: true });
});
// The challenge (Epic 2): a member's photo post, and a post's photo for members only.
function challengeProblem(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const known: Record<string, [string, 400 | 403 | 404 | 413 | 415]> = {
    NOT_A_MEMBER: [challengeMessages.notMember, 403],
    NOT_A_PHOTO: [challengeMessages.notPhoto, 415],
    TOO_BIG: [challengeMessages.tooBig, 413],
    REFUSED: [challengeMessages.refused, 400],
    NOT_FOUND: [challengeMessages.notFound, 404],
  };
  if (!known[message]) throw error;
  return known[message];
}
app.post("/api/challenge/posts", async (c) => {
  const form = await c.req.formData().catch(() => null);
  const photo = form?.get("photo");
  const fields = challengePostInput.parse({
    id: form?.get("id"),
    weekId: form?.get("weekId"),
    caption: form?.get("caption") ?? "",
  });
  if (!(photo instanceof File))
    return c.json({ error: challengeMessages.notPhoto }, 415);
  try {
    const posted = await c.get("services").challenge.post({
      ...fields,
      photo: {
        bytes: new Uint8Array(await photo.arrayBuffer()),
        type: photo.type,
      },
    });
    return c.json({ posted: true, id: posted.id }, 201);
  } catch (error) {
    const [message, status] = challengeProblem(error);
    return c.json({ error: message }, status);
  }
});
app.get("/api/challenge/photos/:postId", async (c) => {
  const postId = challengePostId.parse(c.req.param("postId"));
  try {
    const { blob, type } = await c.get("services").challenge.photo(postId);
    return new Response(blob, {
      headers: {
        "Content-Type": type,
        "Content-Disposition": 'attachment; filename="challenge-photo"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Request-Id": c.get("requestId"),
      },
    });
  } catch (error) {
    const [message, status] = challengeProblem(error);
    return c.json({ error: message }, status);
  }
});
// Adding next week (Epic 3): the founder only. The week and its recipe photo arrive together.
function weekProblem(error: unknown): [string, 400 | 403 | 413 | 415] {
  if (error instanceof WeekProblem) {
    if (error.kind === "MISSING") return [missingMessage(error.missing), 400];
    if (error.kind === "NOT_A_PHOTO") return [weekMessages.notPhoto, 415];
    if (error.kind === "TOO_BIG") return [weekMessages.tooBig, 413];
    if (error.kind === "NOT_CAPTIONS") return [weekMessages.notCaptions, 400];
    if (error.kind === "NOT_A_VIDEO_ADDRESS")
      return [weekMessages.notVideoAddress, 400];
    return [weekMessages.past, 400];
  }
  if (error instanceof Error && error.message === "NOT_FOUNDER")
    return [weekMessages.notFounder, 403];
  throw error;
}
app.post("/api/weeks", async (c) => {
  // The founder only: anyone else is refused before anything they sent is read.
  if (!(await c.get("services").members.access()).founder)
    return c.json({ error: weekMessages.notFounder }, 403);
  const form = await c.req.formData().catch(() => null);
  const id = challengePostId.parse(form?.get("id"));
  const raw = form?.get("week");
  const draft = weekDraftInput.parse(
    typeof raw === "string" ? JSON.parse(raw) : {},
  );
  const photo = form?.get("photo");
  try {
    const scheduled = await c.get("services").publishing.schedule({
      id,
      draft,
      photo:
        photo instanceof File && photo.size > 0
          ? {
              bytes: new Uint8Array(await photo.arrayBuffer()),
              type: photo.type,
            }
          : null,
    });
    return c.json(scheduled, 201);
  } catch (error) {
    const [message, status] = weekProblem(error);
    return c.json({ error: message }, status);
  }
});
app.get("/api/weeks/:weekId/photo", async (c) => {
  const weekId = challengePostId.parse(c.req.param("weekId"));
  try {
    const blob = await c.get("services").publishing.photo(weekId);
    return new Response(blob, {
      headers: {
        "Content-Type": blob.type || "image/jpeg",
        "Content-Disposition": 'attachment; filename="recipe-photo"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Request-Id": c.get("requestId"),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "NOT_FOUND" || message === "NOT_A_MEMBER")
      return c.json({ error: "Not found." }, 404);
    throw error;
  }
});
app.post("/api/mcp", async (c) => {
  const server = new McpServer({ name: "chilli-app", version: appVersion });
  server.registerTool(
    "system_status",
    {
      description:
        "Read the base version and confirm the current authenticated account boundary.",
      inputSchema: {},
    },
    async () => ({
      content: [
        {
          type: "text",
          text: JSON.stringify({ version: appVersion, authenticated: true }),
        },
      ],
    }),
  );
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(c.req.raw);
});
app.onError((error, c) => {
  const conflict = error.message === "FILE_EXISTS";
  const invalid = error.name === "ZodError";
  return c.json(
    {
      error: conflict
        ? "A file with that name already exists. Rename your file and try again."
        : invalid
          ? "Check the information and try again."
          : "We cannot complete this right now. Please try again.",
      requestId: c.get("requestId"),
    },
    conflict ? 409 : invalid ? 400 : 503,
  );
});
app.notFound((c) => c.json({ error: "Not found." }, 404));
export default app;
