import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { openingTimestamp } from "../../../../../../packages/contracts/src/opening";
import type { Configuration } from "../../../../../../packages/config/src";

const stripeObject = z.object({ id: z.string(), livemode: z.boolean() });
const checkoutEvent = z.object({
  id: z.string().regex(/^evt_[a-zA-Z0-9]+$/),
  livemode: z.boolean(),
  type: z.string(),
  data: z.object({ object: stripeObject.passthrough() }),
});
const attemptMetadata = z.object({
  chilli_attempt: z.uuid(),
  chilli_price: z.string(),
});
const subscription = stripeObject.extend({
  metadata: z.record(z.string(), z.string()),
});
const charge = stripeObject.extend({
  invoice: z.string().nullable(),
  paid: z.boolean(),
  captured: z.boolean(),
  refunded: z.boolean(),
});
const invoice = stripeObject.extend({
  subscription: z.string().nullable(),
  charge: z.string().nullable(),
  status: z.string(),
  currency: z.string(),
  amount_paid: z.number(),
  lines: z.object({
    has_more: z.boolean(),
    data: z.array(
      z.object({
        price: z.object({ id: z.string() }).nullable(),
        period: z.object({ start: z.number(), end: z.number() }),
        quantity: z.number().nullable(),
        proration: z.boolean(),
      }),
    ),
  }),
});
const checkoutSession = stripeObject.extend({
  url: z.url().nullable(),
  status: z.string().nullable(),
});
const price = stripeObject.extend({
  active: z.literal(true),
  currency: z.literal("gbp"),
  unit_amount: z.literal(800),
  type: z.literal("recurring"),
  recurring: z.object({
    interval: z.literal("month"),
    interval_count: z.literal(1),
    usage_type: z.literal("licensed"),
  }),
});
type StripeSettings = {
  livemode: boolean;
  key: string;
  webhookSecret: string;
  price: string;
  databaseKey: string;
};

export function usesLiveStripe(config: Configuration) {
  return config.APP_ENV === "production" && !config.DEMO_EMAIL;
}

/** Check the project's payment mode without using a privileged database key. */
export async function databaseMatchesStripeMode(config: Configuration) {
  try {
    const response = await fetch(
      config.SUPABASE_URL + "/rest/v1/rpc/stripe_livemode",
      {
        method: "POST",
        headers: {
          apikey: config.SUPABASE_PUBLISHABLE_KEY,
          "Content-Type": "application/json",
        },
        body: "{}",
        redirect: "manual",
        signal: AbortSignal.timeout(3000),
      },
    );
    return response.ok && (await response.json()) === usesLiveStripe(config);
  } catch {
    return false;
  }
}

export function stripeSettings(
  config: Configuration,
  bindings: object,
): StripeSettings | null {
  const env = bindings as Record<string, unknown>;
  const livemode = usesLiveStripe(config);
  const prefix = livemode ? "CHILLI_STRIPE_LIVE_" : "CHILLI_STRIPE_TEST_";
  const key = env[prefix + "SECRET_KEY"];
  const webhookSecret = env[prefix + "WEBHOOK_SECRET"];
  const price = env[prefix + "PRICE_ID"];
  const keyPattern = livemode ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/;
  const databaseKey = env.CHILLI_STRIPE_DATABASE_KEY;
  if (
    config.DEMO_EMAIL ||
    typeof key !== "string" ||
    !keyPattern.test(key) ||
    typeof webhookSecret !== "string" ||
    !webhookSecret.startsWith("whsec_") ||
    typeof price !== "string" ||
    !/^price_[a-zA-Z0-9]+$/.test(price) ||
    typeof databaseKey !== "string" ||
    databaseKey.length < 20
  )
    return null;
  return { livemode, key, webhookSecret, price, databaseKey };
}

function stripeRequest(settings: StripeSettings, request = fetch) {
  return async <T extends { livemode: boolean }>(
    path: string,
    shape: z.ZodType<T>,
    form?: URLSearchParams,
    idempotencyKey?: string,
  ): Promise<T> => {
    const response = await request("https://api.stripe.com/v1/" + path, {
      method: form ? "POST" : "GET",
      body: form,
      headers: {
        Authorization: "Bearer " + settings.key,
        "Stripe-Version": "2024-06-20",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      signal: AbortSignal.timeout(8000),
      redirect: "manual",
    });
    if (!response.ok) throw new Error("STRIPE_UNAVAILABLE");
    const object = shape.parse(await response.json());
    if (object.livemode !== settings.livemode)
      throw new Error("STRIPE_MODE_MISMATCH");
    return object;
  };
}

async function verifiedEvent(raw: string, signature: string, secret: string) {
  const parts = signature.split(",").map((part) => part.trim().split("="));
  const timestamp = parts.find(([name]) => name === "t")?.[1];
  if (
    !timestamp ||
    !/^\d+$/.test(timestamp) ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 300
  )
    return null;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  for (const [name, sig] of parts) {
    if (name !== "v1" || !/^[a-f0-9]{64}$/.test(sig ?? "")) continue;
    const bytes = Uint8Array.from(sig.match(/../g)!, (part) =>
      Number.parseInt(part, 16),
    );
    if (
      await crypto.subtle.verify(
        "HMAC",
        key,
        bytes,
        encoder.encode(timestamp + "." + raw),
      )
    ) {
      try {
        const event = checkoutEvent.safeParse(JSON.parse(raw));
        return event.success ? event.data : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function checkoutUrl(session: z.infer<typeof checkoutSession>) {
  if (session.status !== "open" || !session.url) return null;
  const url = new URL(session.url);
  if (url.origin !== "https://checkout.stripe.com")
    throw new Error("CHECKOUT_UNAVAILABLE");
  return url.href;
}

export function stripeMembership(
  config: Configuration,
  settings: StripeSettings,
  request = fetch,
) {
  const db = createClient(config.SUPABASE_URL, settings.databaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, signal: AbortSignal.timeout(8000) }),
    },
  });
  const stripe = stripeRequest(settings, request);
  const sessionId = settings.livemode
    ? /^cs_live_[a-zA-Z0-9]+$/
    : /^cs_test_[a-zA-Z0-9]+$/;
  return {
    async checkout(userId: string) {
      const verifiedPrice = await stripe("prices/" + settings.price, price);
      const { data: attempt, error } = await db.rpc("open_stripe_checkout", {
        person: userId,
        chosen_price: settings.price,
        payment_livemode: verifiedPrice.livemode,
      });
      if (error) throw new Error("CHECKOUT_UNAVAILABLE");
      if (!attempt) return null;
      const { data: details, error: readError } = await db
        .from("stripe_checkout_attempts")
        .select("checkout_session, created_at")
        .eq("id", attempt)
        .single();
      if (readError) throw new Error("CHECKOUT_UNAVAILABLE");
      if (details.checkout_session) {
        if (!sessionId.test(details.checkout_session))
          throw new Error("CHECKOUT_UNAVAILABLE");
        return checkoutUrl(
          await stripe(
            "checkout/sessions/" + details.checkout_session,
            checkoutSession,
          ),
        );
      }
      if (Date.now() - Date.parse(details.created_at) >= 23 * 60 * 60 * 1000)
        throw new Error("CHECKOUT_REQUIRES_RECONCILIATION");
      const form = new URLSearchParams({
        mode: "subscription",
        "payment_method_types[0]": "card",
        "line_items[0][price]": settings.price,
        "line_items[0][quantity]": "1",
        client_reference_id: attempt,
        "metadata[chilli_attempt]": attempt,
        "metadata[chilli_price]": settings.price,
        "subscription_data[metadata][chilli_attempt]": attempt,
        "subscription_data[metadata][chilli_price]": settings.price,
        success_url: config.APP_ORIGIN + "/membership?checkout=returned",
        cancel_url: config.APP_ORIGIN + "/membership?checkout=cancelled",
      });
      if (Date.now() < openingTimestamp * 1000) {
        form.set(
          "subscription_data[billing_cycle_anchor]",
          String(openingTimestamp),
        );
        form.set("subscription_data[proration_behavior]", "none");
      }
      const session = await stripe(
        "checkout/sessions",
        checkoutSession,
        form,
        attempt,
      );
      if (!sessionId.test(session.id)) throw new Error("CHECKOUT_UNAVAILABLE");
      const { error: saveError } = await db
        .from("stripe_checkout_attempts")
        .update({ checkout_session: session.id })
        .eq("id", attempt);
      if (saveError) throw new Error("CHECKOUT_UNAVAILABLE");
      return checkoutUrl(session);
    },

    async receive(raw: string, signature: string) {
      const event = await verifiedEvent(raw, signature, settings.webhookSecret);
      if (
        !event ||
        event.livemode !== settings.livemode ||
        event.data.object.livemode !== settings.livemode
      )
        return false;
      const object = event.data.object;
      let source: Record<string, unknown>;
      let subscriptionId: string | null = null;
      let closes = false;
      let period: {
        id: string;
        starts: string;
        ends: string;
        refunded: boolean;
      } | null = null;
      if (event.type === "checkout.session.expired") {
        source = object;
        closes = true;
      } else if (event.type === "customer.subscription.deleted") {
        source = object;
        subscriptionId = object.id;
        closes = true;
      } else if (
        event.type === "invoice.paid" ||
        event.type === "charge.refunded"
      ) {
        const invoiceId =
          event.type === "invoice.paid" ? object.id : object.invoice;
        if (
          typeof invoiceId !== "string" ||
          !/^in_[a-zA-Z0-9]+$/.test(invoiceId)
        )
          return true;
        const paid = await stripe("invoices/" + invoiceId, invoice);
        if (
          !paid.subscription ||
          !paid.charge ||
          paid.status !== "paid" ||
          paid.currency !== "gbp" ||
          paid.amount_paid !== 800
        )
          return true;
        if (
          !/^sub_[a-zA-Z0-9]+$/.test(paid.subscription) ||
          !/^ch_[a-zA-Z0-9]+$/.test(paid.charge)
        )
          return false;
        const currentCharge = await stripe("charges/" + paid.charge, charge);
        if (
          !currentCharge.paid ||
          !currentCharge.captured ||
          currentCharge.invoice !== paid.id
        )
          return true;
        const line = paid.lines.data[0];
        if (
          paid.lines.has_more ||
          paid.lines.data.length !== 1 ||
          line.price?.id !== settings.price ||
          line.quantity !== 1 ||
          line.period.start < openingTimestamp ||
          line.proration
        )
          return true;
        subscriptionId = paid.subscription;
        source = await stripe("subscriptions/" + subscriptionId, subscription);
        period = {
          id: paid.id,
          starts: new Date(line.period.start * 1000).toISOString(),
          ends: new Date(line.period.end * 1000).toISOString(),
          refunded: currentCharge.refunded,
        };
      } else {
        return true;
      }
      const metadata = attemptMetadata.safeParse(source.metadata);
      // The Stripe account may also contain unrelated products.
      if (!metadata.success || metadata.data.chilli_price !== settings.price)
        return true;
      const { error } = await db.rpc("apply_stripe_checkout_event", {
        event_id: event.id,
        attempt_id: metadata.data.chilli_attempt,
        chosen_price: settings.price,
        subscription_id: subscriptionId,
        closes,
        invoice_id: period?.id ?? null,
        starts: period?.starts ?? null,
        ends: period?.ends ?? null,
        was_refunded: period?.refunded ?? false,
        payment_livemode: event.livemode,
      });
      if (error) throw new Error("STRIPE_EVENT_NOT_SAVED");
      return true;
    },
  };
}
