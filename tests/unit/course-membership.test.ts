import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import worker from "../../apps/api/src/index";

const app = "http://127.0.0.1:21925";
const db = "http://127.0.0.1:21921";
const anon = process.env.CHILLI_COURSE_PUBLIC ?? "";
const service = process.env.CHILLI_COURSE_DB ?? "";

type Actor = { id: string; email: string; password: string };
const credential = (actor: Actor) => ({
  email: actor.email,
  password: actor.password,
});

describe.skipIf(!process.env.CHILLI_COURSE_SECURITY)(
  "local Chilli security rules",
  () => {
    const session = (key: string) =>
      createClient(db, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    let admin: ReturnType<typeof session>;
    let actors: Record<string, Actor>;
    let nadia: ReturnType<typeof session>;
    let tom: ReturnType<typeof session>;
    let dee: ReturnType<typeof session>;
    let tokens: Record<string, string>;
    const bindings = {
      APP_ENV: "local",
      APP_ORIGIN: app,
      SUPABASE_URL: db,
      SUPABASE_PUBLISHABLE_KEY: anon,
    };
    const bearer = (token: string) => ({ Authorization: "Bearer " + token });

    beforeAll(async () => {
      admin = session(service);
      actors = JSON.parse(
        readFileSync(".local/course-accounts.json", "utf8"),
      ) as Record<string, Actor>;
      [nadia, tom, dee] = [session(anon), session(anon), session(anon)];
      tokens = {};
      const sam = session(anon);
      for (const [who, client] of [
        ["nadia", nadia],
        ["tom", tom],
        ["dee", dee],
        ["sam", sam],
      ] as const) {
        const signed = await client.auth.signInWithPassword(
          credential(actors[who]),
        );
        if (signed.error || !signed.data.session)
          throw new Error("Local account fixture sign-in failed.");
        tokens[who] = signed.data.session.access_token;
      }
    });

    afterEach(() => vi.unstubAllGlobals());

    it("keeps test payments and reservations out of live membership", async () => {
      const member = async () => {
        const { data, error } = await tom.rpc("my_access").single();
        expect(error).toBeNull();
        return (data as { member: boolean } | null)?.member;
      };
      const mode = (live: boolean) =>
        execFileSync(
          "docker",
          [
            "exec",
            "-i",
            "supabase_db_chilli-public-course",
            "psql",
            "-U",
            "postgres",
            "-d",
            "postgres",
            "-v",
            "ON_ERROR_STOP=1",
          ],
          {
            input:
              "update chilli_private.stripe_settings set livemode = " +
              live +
              " where singleton;",
            stdio: ["pipe", "ignore", "pipe"],
          },
        );
      const reservation = {
        person: actors.tom.id,
        chosen_price: "price_CourseFixture",
      };
      const before = await tom.from("weeks").select("id");
      expect(before.error).toBeNull();
      expect(before.data?.length).toBeGreaterThan(0);
      expect(await member()).toBe(true);
      mode(true);
      try {
        expect(await member()).toBe(false);
        expect(
          await tom
            .from("weeks")
            .select("id")
            .then(({ data }) => data),
        ).toEqual([]);
        const refused = await admin.rpc("open_stripe_checkout", {
          ...reservation,
          payment_livemode: false,
        });
        expect(refused.error).not.toBeNull();
        const live = await admin.rpc("open_stripe_checkout", {
          ...reservation,
          payment_livemode: true,
        });
        expect(live.error).toBeNull();
        expect(typeof live.data).toBe("string");
        const invoice = {
          event_id: "evt_ModeFixture",
          attempt_id: live.data,
          chosen_price: reservation.chosen_price,
          subscription_id: null,
          closes: true,
          invoice_id: "in_ModeFixture",
          starts: new Date(Date.now() - 1000).toISOString(),
          ends: new Date(Date.now() + 60000).toISOString(),
          was_refunded: false,
        };
        const wrongMode = await admin.rpc("apply_stripe_checkout_event", {
          ...invoice,
          payment_livemode: false,
        });
        expect(wrongMode.error).not.toBeNull();
        expect(await member()).toBe(false);
        const rightMode = await admin.rpc("apply_stripe_checkout_event", {
          ...invoice,
          payment_livemode: true,
        });
        expect(rightMode.error).toBeNull();
        expect(await member()).toBe(true);
        const founder = session(anon);
        const signed = await founder.auth.signInWithPassword(
          credential(actors.priya),
        );
        expect(Boolean(signed.data.session)).toBe(true);
        const list = await founder.rpc("founder_members");
        expect(list.error).toBeNull();
        expect(
          list.data
            .filter(
              (row: { email: string; source: string }) =>
                row.email === actors.tom.email && row.source === "stripe",
            )
            .map((row: { is_test: boolean }) => row.is_test)
            .sort(),
        ).toEqual([false, true]);
      } finally {
        mode(false);
      }
    });

    it("keeps private progress and files isolated and requires membership on every shared read", async () => {
      const found = await nadia
        .from("weeks")
        .select("id")
        .eq("number", 1)
        .single();
      expect(found.error).toBeNull();
      const weekId = found.data!.id as string;
      expect(
        (
          await nadia.from("ticks").insert({
            member_id: actors.nadia.id,
            week_id: weekId,
            thing: "recipe",
          })
        ).error,
      ).toBeNull();
      expect(
        (
          await tom
            .from("ticks")
            .select("thing")
            .eq("member_id", actors.nadia.id)
        ).data,
      ).toEqual([]);
      expect(
        (
          await tom
            .from("ticks")
            .delete()
            .eq("member_id", actors.nadia.id)
            .select("thing")
        ).data,
      ).toEqual([]);
      expect((await nadia.from("ticks").select("thing")).data).toEqual([
        { thing: "recipe" },
      ]);
      expect(
        (
          await tom.from("ticks").insert({
            member_id: actors.nadia.id,
            week_id: weekId,
            thing: "post",
          })
        ).error,
      ).not.toBeNull();

      const path = actors.nadia.id + "/recipe.txt";
      expect(
        (
          await nadia.storage
            .from("private-files")
            .upload(path, new Blob(["notes"], { type: "text/plain" }))
        ).error,
      ).toBeNull();
      expect(
        (await tom.storage.from("private-files").download(path)).error,
      ).not.toBeNull();
      await tom.storage.from("private-files").remove([path]);
      expect(
        (await nadia.storage.from("private-files").download(path)).error,
      ).toBeNull();

      const posts = await tom
        .from("challenge_posts")
        .select("id,photo_path")
        .eq("author_id", actors.nadia.id);
      expect(posts.data).toHaveLength(1);
      const post = posts.data![0];
      expect(
        (
          await tom
            .from("challenge_posts")
            .delete()
            .eq("id", post.id)
            .select("id")
        ).data,
      ).toEqual([]);
      expect(
        (await nadia.from("challenge_posts").select("id").eq("id", post.id))
          .data,
      ).toHaveLength(1);
      expect((await dee.from("weeks").select("id")).data).toEqual([]);
      expect((await dee.from("challenge_posts").select("id")).data).toEqual([]);
      expect(
        (await dee.storage.from("challenge-photos").download(post.photo_path))
          .error,
      ).not.toBeNull();
      expect(
        (await dee.rpc("is_member", { person: actors.nadia.id })).error,
      ).not.toBeNull();
      expect((await tom.rpc("founder_members")).error).not.toBeNull();
      expect(
        (
          await dee.rpc("open_stripe_checkout", {
            person: actors.dee.id,
            chosen_price: "price_Mock",
          })
        ).error,
      ).not.toBeNull();

      expect((await fetch(app + "/api/trpc/thisWeek")).status).toBe(401);
      expect(
        (
          await fetch(app + "/api/trpc/thisWeek", {
            headers: bearer(tokens.dee),
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await fetch(app + "/api/challenge/photos/" + post.id, {
            headers: bearer(tokens.dee),
          })
        ).status,
      ).toBe(403);
      expect((await fetch(app + "/weeks/practice-video.mp4")).status).toBe(404);
      const privateVideo = app + "/api/week-media/practice-video.mp4";
      expect(
        (await fetch(privateVideo, { headers: bearer(tokens.dee) })).status,
      ).toBe(403);
      const video = await fetch(privateVideo, { headers: bearer(tokens.tom) });
      expect(video.status).toBe(200);
      expect(video.headers.get("content-type")).toContain("video/mp4");
      await video.body?.cancel();
    });

    it("only returns a read-only demo session and keeps its configured password server-side", async () => {
      const owner = {
        ...bindings,
        DEMO_EMAIL: actors.priya.email,
        DEMO_PASSWORD: actors.priya.password,
      };
      const signIn = (env: typeof owner) =>
        worker.request(app + "/api/demo/session", { method: "POST" }, env);
      const config = await worker.request(app + "/api/config", {}, owner);
      const publicConfig = (await config.json()) as Record<string, unknown>;
      expect(publicConfig.demo).toBe(true);
      expect(JSON.stringify(publicConfig).includes(actors.priya.password)).toBe(
        false,
      );
      expect(JSON.stringify(publicConfig).includes(actors.priya.email)).toBe(
        false,
      );
      expect((await signIn(owner)).status).toBe(503);

      expect(
        (await admin.from("demo_users").insert({ user_id: actors.sam.id }))
          .error,
      ).toBeNull();
      const demo = {
        ...bindings,
        DEMO_EMAIL: actors.sam.email,
        DEMO_PASSWORD: actors.sam.password,
      };
      const login = await signIn(demo);
      expect(login.status).toBe(200);
      const session = (await login.json()) as { access_token: string };
      const refused = await worker.request(
        app + "/api/files/test.txt",
        {
          method: "PUT",
          body: "demo write",
          headers: {
            ...bearer(session.access_token),
            "Content-Type": "text/plain",
          },
        },
        demo,
      );
      expect(refused.status).toBe(403);
      expect(refused.headers.get("X-Demo-Refused")).toBe("1");
    });

    it("grants only a verified paid period, handles retries, cancellation and refund in Stripe test mode", async () => {
      const signingSecret = "whsec_" + randomUUID();
      const env = {
        ...bindings,
        CHILLI_STRIPE_TEST_SECRET_KEY: "sk" + "_test_" + randomUUID(),
        CHILLI_STRIPE_TEST_WEBHOOK_SECRET: signingSecret,
        CHILLI_STRIPE_TEST_PRICE_ID: "price_Mock",
        CHILLI_STRIPE_DATABASE_KEY: service,
      };
      const nativeFetch = fetch;
      const data = (id: string, rest: object) => ({
        id,
        livemode: false,
        ...rest,
      });
      let metadata: { chilli_attempt: string; chilli_price: string };
      let calls = 0;
      const checkoutForms: URLSearchParams[] = [];
      let initialInvoice = false;
      let refunded = false;
      let validPeriod = true;
      let paid = true;
      const now = Math.floor(Date.now() / 1000);
      vi.stubGlobal(
        "fetch",
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(
            input instanceof Request ? input.url : input.toString(),
          );
          if (url.origin !== "https://api.stripe.com")
            return nativeFetch(input, init);
          const path = url.pathname;
          if (path === "/v1/prices/price_Mock")
            return Response.json(
              data("price_Mock", {
                active: true,
                currency: "gbp",
                unit_amount: 800,
                type: "recurring",
                recurring: {
                  interval: "month",
                  interval_count: 1,
                  usage_type: "licensed",
                },
              }),
            );
          if (path === "/v1/checkout/sessions") {
            calls++;
            const form = new URLSearchParams(String(init?.body));
            expect(form.get("line_items[0][price]")).toBe("price_Mock");
            expect(form.get("mode")).toBe("subscription");
            checkoutForms.push(form);
            metadata = {
              chilli_attempt: form.get("client_reference_id")!,
              chilli_price: "price_Mock",
            };
            expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(
              metadata.chilli_attempt,
            );
          }
          if (path.startsWith("/v1/checkout/sessions"))
            return Response.json(
              data(
                path.endsWith("/sessions") && calls > 1
                  ? "cs_test_Other"
                  : "cs_test_Mock",
                {
                  status: "open",
                  url: "https://checkout.stripe.com/c/pay/mock",
                },
              ),
            );
          if (path.startsWith("/v1/invoices/"))
            return Response.json(
              data(path.split("/").at(-1)!, {
                subscription: "sub_Mock",
                charge: validPeriod ? "ch_Mock" : "ch_Old",
                status: paid ? "paid" : "open",
                currency: "gbp",
                amount_paid: paid && !initialInvoice ? 800 : 0,
                lines: {
                  has_more: false,
                  data: [
                    {
                      price: { id: "price_Mock" },
                      quantity: 1,
                      proration: false,
                      period: {
                        start: now - 86400,
                        end: now + (validPeriod ? 86400 : -3600),
                      },
                    },
                  ],
                },
              }),
            );
          if (path.startsWith("/v1/charges/"))
            return Response.json(
              data(path.split("/").at(-1)!, {
                invoice: validPeriod ? "in_Mock" : "in_Old",
                paid: true,
                captured: true,
                refunded,
              }),
            );
          if (path === "/v1/subscriptions/sub_Mock")
            return Response.json(data("sub_Mock", { metadata }));
          throw new Error("Unexpected Stripe mock route.");
        },
      );

      const checkout = (token?: string, override = env) =>
        worker.request(
          app + "/api/stripe/checkout",
          {
            method: "POST",
            headers: token ? bearer(token) : {},
          },
          override,
        );
      const webhook = (
        id: string,
        type: string,
        object: object,
        valid = true,
      ) => {
        const body = JSON.stringify(data(id, { type, data: { object } }));
        const time = Math.floor(Date.now() / 1000);
        const hash = createHmac("sha256", valid ? signingSecret : randomUUID())
          .update(time + "." + body)
          .digest("hex");
        return worker.request(
          app + "/api/stripe/webhook",
          {
            method: "POST",
            body,
            headers: { "Stripe-Signature": "t=" + time + ",v1=" + hash },
          },
          env,
        );
      };
      const access = async () => {
        const { data } = await dee.rpc("my_access").single();
        return (data as { member: boolean } | null)?.member;
      };
      expect(await access()).toBe(false);
      expect((await checkout()).status).toBe(401);
      expect(
        (
          await checkout(tokens.dee, {
            ...env,
            CHILLI_STRIPE_TEST_SECRET_KEY: "sk" + "_live_" + randomUUID(),
          })
        ).status,
      ).toBe(503);
      const opens = Date.parse("2026-11-16T00:00:00Z");
      const nowSpy = vi.spyOn(Date, "now").mockReturnValue(opens - 3600000);
      try {
        expect((await checkout(tokens.dee)).status).toBe(201);
        expect((await checkout(tokens.dee)).status).toBe(201);
      } finally {
        nowSpy.mockRestore();
      }
      expect(
        checkoutForms[0].get("subscription_data[billing_cycle_anchor]"),
      ).toBe(String(opens / 1000));
      expect(
        checkoutForms[0].get("subscription_data[proration_behavior]"),
      ).toBe("none");
      expect(await access()).toBe(false);
      expect(calls).toBe(1);
      const firstMetadata = metadata!;
      expect((await checkout(tokens.sam)).status).toBe(201);
      expect(
        checkoutForms[1].has("subscription_data[billing_cycle_anchor]"),
      ).toBe(false);
      expect(
        checkoutForms[1].has("subscription_data[proration_behavior]"),
      ).toBe(false);
      metadata = firstMetadata;
      expect(
        (await webhook("evt_Bad", "invoice.paid", data("in_Mock", {}), false))
          .status,
      ).toBe(400);
      expect(
        (
          await webhook(
            "evt_Unpaid",
            "checkout.session.completed",
            data("cs_test_Mock", { payment_status: "unpaid" }),
          )
        ).status,
      ).toBe(200);
      initialInvoice = true;
      expect(
        (
          await webhook(
            "evt_OpeningInvoice",
            "invoice.paid",
            data("in_Mock", {}),
          )
        ).status,
      ).toBe(200);
      expect(await access()).toBe(false);
      initialInvoice = false;
      paid = false;
      expect(
        (await webhook("evt_Open", "invoice.paid", data("in_Mock", {}))).status,
      ).toBe(200);
      expect(await access()).toBe(false);

      paid = true;
      validPeriod = false;
      expect(
        (await webhook("evt_Old", "invoice.paid", data("in_Old", {}))).status,
      ).toBe(200);
      expect(await access()).toBe(false);
      validPeriod = true;
      expect(
        (await webhook("evt_Paid", "invoice.paid", data("in_Mock", {}))).status,
      ).toBe(200);
      expect(
        (await webhook("evt_Paid", "invoice.paid", data("in_Mock", {}))).status,
      ).toBe(200);
      expect(
        (
          await admin
            .from("stripe_processed_events")
            .select("id")
            .eq("id", "evt_Paid")
        ).data,
      ).toHaveLength(1);
      expect(await access()).toBe(true);
      const aisha = session(anon);
      expect(
        (await aisha.auth.signInWithPassword(credential(actors.aisha))).error,
      ).toBeNull();
      expect((await aisha.rpc("my_access").single()).data).toEqual({
        member: false,
        founder: false,
      });

      expect(
        (
          await webhook(
            "evt_Cancel",
            "customer.subscription.deleted",
            data("sub_Mock", { metadata: metadata! }),
          )
        ).status,
      ).toBe(200);
      expect(await access()).toBe(true);
      refunded = true;
      expect(
        (
          await webhook(
            "evt_Refund",
            "charge.refunded",
            data("ch_Mock", { invoice: "in_Mock" }),
          )
        ).status,
      ).toBe(200);
      expect(await access()).toBe(false);
      refunded = false;
      expect(
        (await webhook("evt_OutOfOrder", "invoice.paid", data("in_Mock", {})))
          .status,
      ).toBe(200);
      expect(await access()).toBe(false);
    });
  },
);
