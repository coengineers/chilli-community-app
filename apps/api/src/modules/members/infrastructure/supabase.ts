import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AccessStore,
  GumroadConnectionStore,
  MemberList,
  NotificationDesk,
} from "../application/service";
import { isOutcome } from "../domain/notification";
/** A refusal from the store because the person is not the founder. */
function refusal(error: { code?: string } | null) {
  if (error?.code === "42501") return new Error("NOT_FOUNDER");
  if (error?.code === "22023") return new Error("REFUSED");
  return new Error("DEPENDENCY_UNAVAILABLE");
}
export function accessStore(client: SupabaseClient): AccessStore {
  let cached: Promise<{
    member: boolean;
    founder: boolean;
    ended?: boolean;
  }> | null = null;
  return {
    mine() {
      cached ??= (async () => {
        const { data, error } = await client.rpc("my_access").single();
        if (error || !data) throw new Error("DEPENDENCY_UNAVAILABLE");
        const row = data as {
          member: boolean;
          founder: boolean;
          ended?: boolean;
        };
        const member = row.member === true;
        const founder = row.founder === true;
        if (member) return { member, founder };
        const history = await client.rpc("my_membership_ended");
        if (history.error) throw new Error("DEPENDENCY_UNAVAILABLE");
        return { member, founder, ended: history.data === true };
      })();
      cached.catch(() => (cached = null));
      return cached;
    },
  };
}
type MemberRecord = {
  email: string;
  joined_at: string;
  source: string;
  ends_at: string | null;
  ended_reason: string | null;
  is_test: boolean;
};
export function memberList(client: SupabaseClient): MemberList {
  return {
    async list() {
      const { data, error } = await client.rpc("founder_members");
      if (error) throw refusal(error);
      return (data as MemberRecord[]).map((row) => ({
        email: row.email,
        joinedAt: row.joined_at,
        source:
          row.source === "practice" || row.source === "stripe"
            ? row.source
            : "gumroad",
        endsAt: row.ends_at,
        endedReason: row.ended_reason,
        isTest: row.is_test,
      }));
    },
  };
}
export function gumroadConnection(
  client: SupabaseClient,
): GumroadConnectionStore {
  return {
    async status() {
      const { data, error } = await client.rpc("gumroad_status");
      if (error) throw refusal(error);
      const row = (data as { product: string; connected_at: string }[])[0];
      return row
        ? { product: row.product, connectedAt: row.connected_at }
        : null;
    },
    async connect(product) {
      const { data, error } = await client.rpc("connect_gumroad", {
        p_product: product,
      });
      if (error || typeof data !== "string") throw refusal(error);
      return data;
    },
  };
}
/** Gumroad's messages arrive with no sign-in: the store checks the private part itself. */
export function notificationDesk(client: SupabaseClient): NotificationDesk {
  return {
    async handle(privatePart, fields) {
      const { data, error } = await client.rpc("gumroad_notification", {
        p_key: privatePart,
        p_fields: fields,
      });
      if (error || !isOutcome(data)) throw new Error("DEPENDENCY_UNAVAILABLE");
      return data;
    },
  };
}
