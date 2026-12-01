import {
  isPrivatePart,
  membershipStatus,
  type NotificationFields,
  type Outcome,
} from "../domain/notification";
/** What the signed-in person may reach. Always about the person signed in. */
export interface AccessStore {
  mine(): Promise<{ member: boolean; founder: boolean; ended?: boolean }>;
}
export interface MemberRow {
  email: string;
  joinedAt: string;
  source: "gumroad" | "practice" | "stripe";
  endsAt: string | null;
  endedReason: string | null;
  isTest: boolean;
}
/** The members list, for the founder only (the store refuses anyone else). */
export interface MemberList {
  list(): Promise<MemberRow[]>;
}
/** The Gumroad connection, for the founder only (the store refuses anyone else). */
export interface GumroadConnectionStore {
  status(): Promise<{ product: string; connectedAt: string } | null>;
  /** Makes a new private part for the notification address, returned once. */
  connect(product: string): Promise<string>;
}
/** Hands one Gumroad message to the store, which checks it and handles it once. */
export interface NotificationDesk {
  handle(privatePart: string, fields: NotificationFields): Promise<Outcome>;
}

export function membersService(
  access: AccessStore,
  members: MemberList,
  gumroad: GumroadConnectionStore,
  now: () => Date = () => new Date(),
) {
  async function mustBeFounder() {
    if (!(await access.mine()).founder) throw new Error("NOT_FOUNDER");
  }
  return {
    access: () => access.mine(),
    async members() {
      await mustBeFounder();
      const rows = await members.list();
      return rows.map((row) => ({
        ...row,
        status: membershipStatus(row.endsAt, now()),
      }));
    },
    async gumroad() {
      await mustBeFounder();
      return { connection: await gumroad.status() };
    },
    async connectGumroad(product: string) {
      await mustBeFounder();
      return { privatePart: await gumroad.connect(product.trim()) };
    },
  };
}

/** Gumroad's doorway: no sign-in, so the private part of the address is the first check. */
export function gumroadDesk(desk: NotificationDesk) {
  return {
    async receive(
      privatePart: string,
      fields: NotificationFields | null,
    ): Promise<Outcome> {
      if (!isPrivatePart(privatePart) || !fields) return "refused";
      return desk.handle(privatePart, fields);
    },
  };
}
