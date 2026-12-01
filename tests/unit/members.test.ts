import { expect, it } from "vitest";
import {
  answerFor,
  isPrivatePart,
  membershipStatus,
  readNotification,
} from "../../apps/api/src/modules/members/domain/notification";
import {
  gumroadDesk,
  membersService,
} from "../../apps/api/src/modules/members/application/service";
import { publishingService } from "../../apps/api/src/modules/weeks/application/publishing";
const privatePart = "a".repeat(64);
it("keeps only the Gumroad fields the app reads, as plain text", () => {
  expect(
    readNotification({
      sale_id: "s1",
      email: "sample-17@example.test",
      product_id: "p1",
      "card[visual]": "**** 4242",
      full_name: "A Buyer",
      custom: new File(["x"], "x.txt"),
    }),
  ).toEqual({ sale_id: "s1", email: "sample-17@example.test", product_id: "p1" });
  expect(readNotification({ full_name: "Only a name" })).toBeNull();
  expect(readNotification(null)).toBeNull();
  expect(readNotification({ sale_id: "x".repeat(1001) })).toBeNull();
});
it("knows the shape of the private part of the notification address", () => {
  expect(isPrivatePart(privatePart)).toBe(true);
  expect(isPrivatePart("A".repeat(64))).toBe(false);
  expect(isPrivatePart("a".repeat(63))).toBe(false);
  expect(isPrivatePart("../" + "a".repeat(61))).toBe(false);
});
it("answers Gumroad so that only a message the app could not keep is sent again", () => {
  expect(answerFor("accepted")).toBe(200);
  expect(answerFor("duplicate")).toBe(200);
  expect(answerFor("ignored")).toBe(200);
  expect(answerFor("refused")).toBe(404);
  expect(answerFor("unavailable")).toBe(503);
});
it("refuses a message at a wrong-looking address without asking the store", async () => {
  let asked = 0;
  const desk = gumroadDesk({
    handle: async () => {
      asked += 1;
      return "accepted";
    },
  });
  expect(await desk.receive("not-the-private-part", { sale_id: "s1" })).toBe(
    "refused",
  );
  expect(await desk.receive(privatePart, null)).toBe("refused");
  expect(asked).toBe(0);
  expect(await desk.receive(privatePart, { sale_id: "s1" })).toBe("accepted");
  expect(asked).toBe(1);
});
it("says whether a membership is active, ending or ended", () => {
  const now = new Date("2026-10-01T12:00:00Z");
  expect(membershipStatus(null, now)).toBe("active");
  expect(membershipStatus("2026-10-31T00:00:00Z", now)).toBe("ending");
  expect(membershipStatus("2026-10-01T11:59:59Z", now)).toBe("ended");
});
it("gives the members list and the Gumroad connection to the founder only", async () => {
  const list = {
    list: async () => [
      {
        email: "practice@example.test",
        joinedAt: "2026-09-24T09:00:00Z",
        source: "gumroad" as const,
        endsAt: "2026-10-24T09:00:00Z",
        endedReason: "cancelled",
        isTest: true,
      },
    ],
  };
  let made = 0;
  const gumroad = {
    status: async () => null,
    connect: async () => {
      made += 1;
      return "b".repeat(64);
    },
  };
  const now = () => new Date("2026-10-01T00:00:00Z");
  const member = membersService(
    { mine: async () => ({ member: true, founder: false }) },
    list,
    gumroad,
    now,
  );
  await expect(member.members()).rejects.toThrow("NOT_FOUNDER");
  await expect(member.gumroad()).rejects.toThrow("NOT_FOUNDER");
  await expect(member.connectGumroad("p")).rejects.toThrow("NOT_FOUNDER");
  expect(made).toBe(0);
  const founder = membersService(
    { mine: async () => ({ member: true, founder: true }) },
    list,
    gumroad,
    now,
  );
  expect((await founder.members())[0].status).toBe("ending");
  expect(await founder.connectGumroad("  practice-product  ")).toEqual({
    privatePart: "b".repeat(64),
  });
});
const noPhotos = {
  save: async () => undefined,
  load: async () => new Blob(),
};
it("lists every week for the founder as scheduled, this week or past", async () => {
  const week = (id: string, number: number, opensAt: string) => ({
    id,
    number,
    title: "Week " + number,
    isTest: false,
    opensAt,
    recipeTitle: "Recipe " + number,
  });
  const service = publishingService(
    { mine: async () => ({ member: true, founder: true }) },
    {
      listAll: async () => [
        week("a", 1, "2026-09-20T09:00:00Z"),
        week("c", 3, "2026-10-08T09:00:00Z"),
        week("b", 2, "2026-09-27T09:00:00Z"),
      ],
      add: async () => undefined,
    },
    noPhotos,
    () => new Date("2026-10-01T00:00:00Z"),
  );
  expect((await service.weeks()).map((w) => [w.number, w.status])).toEqual([
    [3, "scheduled"],
    [2, "this-week"],
    [1, "past"],
  ]);
  const asMember = publishingService(
    { mine: async () => ({ member: true, founder: false }) },
    { listAll: async () => [], add: async () => undefined },
    noPhotos,
  );
  await expect(asMember.weeks()).rejects.toThrow("NOT_FOUNDER");
});
