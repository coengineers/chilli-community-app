// Rules for Gumroad's sale notification (https://gumroad.com/ping) and for a membership.
// No network, storage or screens here.

/** The Gumroad fields the app reads. Anything else in a message is dropped before it is kept. */
export const notificationFields = [
  "resource_name",
  "sale_id",
  "sale_timestamp",
  "seller_id",
  "product_id",
  "short_product_id",
  "product_permalink",
  "email",
  "user_email",
  "subscription_id",
  "recurrence",
  "is_recurring_charge",
  "refunded",
  "test",
  "cancelled",
  "cancelled_at",
  "ended_at",
  "ended_reason",
  "restarted_at",
] as const;
export type NotificationFields = Partial<
  Record<(typeof notificationFields)[number], string>
>;

/** The private part of the notification address: 64 characters, 0 to 9 and a to f. */
export function isPrivatePart(value: string): boolean {
  return /^[0-9a-f]{64}$/.test(value);
}

/** Keeps only the fields the app reads, as short plain text. Null when nothing usable arrived. */
export function readNotification(
  form: Record<string, unknown> | null,
): NotificationFields | null {
  if (!form) return null;
  const kept: NotificationFields = {};
  for (const name of notificationFields) {
    const value = form[name];
    if (typeof value === "string" && value.length <= 1000) kept[name] = value;
  }
  return Object.keys(kept).length ? kept : null;
}

/** What the store did with a message. */
export type Outcome = "accepted" | "duplicate" | "ignored" | "refused";
export function isOutcome(value: unknown): value is Outcome {
  return ["accepted", "duplicate", "ignored", "refused"].includes(
    value as string,
  );
}

/**
 * The answer Gumroad gets. Gumroad retries only 499, 500, 502, 503 and 504, so a message that is
 * not Chilli's gets 404 (never retried) and one the app could not keep gets 503 (retried).
 */
export function answerFor(outcome: Outcome | "unavailable"): 200 | 404 | 503 {
  if (outcome === "unavailable") return 503;
  return outcome === "refused" ? 404 : 200;
}

/** A membership's status on a given day. */
export function membershipStatus(
  endsAt: string | null,
  now: Date,
): "active" | "ending" | "ended" {
  if (!endsAt) return "active";
  return Date.parse(endsAt) > now.getTime() ? "ending" : "ended";
}
