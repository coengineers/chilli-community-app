import { expect, it } from "vitest";
import {
  arrangeWeeks,
  doneCount,
  hasOpened,
  tickedThings,
  type WeekRecord,
} from "../../apps/api/src/modules/weeks/domain/week";
import {
  weeksService,
  type TickRecord,
  type TickStore,
} from "../../apps/api/src/modules/weeks/application/service";
import { tickInput, weekOutput } from "../../packages/contracts/src";
const now = new Date("2026-09-23T12:00:00Z");
const aMember = { mine: async () => ({ member: true, founder: false }) };
const notAMember = { mine: async () => ({ member: false, founder: false }) };
function memoryTicks(): TickStore & { rows: TickRecord[] } {
  const rows: TickRecord[] = [];
  return {
    rows,
    listMine: async (ids) => rows.filter((r) => ids.includes(r.weekId)),
    add: async (weekId, thing) => {
      if (!rows.some((r) => r.weekId === weekId && r.thing === thing))
        rows.push({ weekId, thing });
    },
    remove: async (weekId, thing) => {
      const i = rows.findIndex((r) => r.weekId === weekId && r.thing === thing);
      if (i >= 0) rows.splice(i, 1);
    },
  };
}
const noPages = { list: async () => [] };
const openWeek: WeekRecord = {
  id: "00000000-0000-4000-8000-000000000009",
  number: 1,
  title: "Week 1",
  isTest: false,
  isDraft: true,
  opensAt: "2026-09-22T09:00:00Z",
  recipe: {} as never,
  video: {} as never,
  post: {} as never,
};
const week = (number: number, opensAt: string) => ({ number, opensAt });
it("shows a week only once it has opened", () => {
  expect(hasOpened({ opensAt: "2026-09-23T11:59:59Z" }, now)).toBe(true);
  expect(hasOpened({ opensAt: "2026-09-23T12:00:01Z" }, now)).toBe(false);
  expect(hasOpened({ opensAt: "not a date" }, now)).toBe(false);
});
it("makes the latest open week This week and every earlier open week a past week", () => {
  const { current, past } = arrangeWeeks(
    [
      week(0, "2026-09-09T09:00:00Z"),
      week(2, "2026-09-30T09:00:00Z"),
      week(1, "2026-09-16T09:00:00Z"),
    ],
    now,
  );
  expect(current?.number).toBe(1);
  expect(past.map((w) => w.number)).toEqual([0]);
});
it("has no This week before the first week opens", () => {
  expect(arrangeWeeks([week(1, "2026-10-01T09:00:00Z")], now)).toEqual({
    current: null,
    past: [],
  });
});
it("never passes on a week the store returns before it opens", async () => {
  const service = weeksService(
    {
      listOpen: async () => [
        {
          id: "00000000-0000-4000-8000-000000000001",
          number: 5,
          title: "Week 5",
          isTest: false,
          isDraft: false,
          opensAt: "2026-12-01T09:00:00Z",
          recipe: {} as never,
          video: {} as never,
          post: {} as never,
        },
      ],
    },
    memoryTicks(),
    noPages,
    aMember,
    () => now,
  );
  expect(await service.thisWeek()).toEqual({ week: null });
  await expect(
    service.tick("00000000-0000-4000-8000-000000000001", "recipe", true),
  ).rejects.toThrow("WEEK_NOT_OPEN");
});
it("refuses week content that points outside the app", () => {
  const photo = { src: "https://tracker.example/p.png", alt: "x" };
  const parsed = weekOutput.shape.recipe.shape.photo.safeParse(photo);
  expect(parsed.success).toBe(false);
});
it("counts each of the week's three things once, in order", () => {
  expect(tickedThings(["post", "recipe", "recipe", "other"])).toEqual([
    "recipe",
    "post",
  ]);
  expect(doneCount(["video", "video", "post", "recipe"])).toBe(3);
});
it("ticks, ticks again without a second tick, and unticks", async () => {
  const store = memoryTicks();
  const service = weeksService(
    { listOpen: async () => [openWeek] },
    store,
    noPages,
    aMember,
    () => now,
  );
  await service.tick(openWeek.id, "recipe", true);
  const again = await service.tick(openWeek.id, "recipe", true);
  expect(again.ticked).toEqual(["recipe"]);
  expect(store.rows).toHaveLength(1);
  expect((await service.thisWeek()).week?.ticked).toEqual(["recipe"]);
  expect((await service.tick(openWeek.id, "recipe", false)).ticked).toEqual([]);
});
it("never takes the member from the request", () => {
  expect(
    tickInput.safeParse({
      weekId: openWeek.id,
      thing: "recipe",
      done: true,
      memberId: "00000000-0000-4000-8000-000000000002",
    }).success,
  ).toBe(false);
  expect(
    tickInput.safeParse({ weekId: openWeek.id, thing: "harvest", done: true })
      .success,
  ).toBe(false);
});
it("lists past weeks with the member's own count, and opens only weeks that have opened", async () => {
  const older: WeekRecord = {
    ...openWeek,
    id: "00000000-0000-4000-8000-000000000008",
    number: 0,
    title: "Test week",
    isTest: true,
    opensAt: "2026-09-15T09:00:00Z",
    recipe: {
      title: "Test recipe",
      photo: { src: "/photos/test.jpg", alt: "A test photo" },
    } as never,
  };
  const later: WeekRecord = {
    ...openWeek,
    id: "00000000-0000-4000-8000-000000000007",
    number: 2,
    opensAt: "2026-09-30T09:00:00Z",
  };
  const store = memoryTicks();
  const service = weeksService(
    { listOpen: async () => [openWeek, older, later] },
    store,
    noPages,
    aMember,
    () => now,
  );
  await service.tick(older.id, "post", true);
  expect(await service.pastWeeks()).toEqual([
    {
      number: 0,
      title: "Test week",
      isTest: true,
      isDraft: true,
      recipeTitle: "Test recipe",
      photo: { src: "/photos/test.jpg", alt: "A test photo" },
      done: 1,
    },
  ]);
  expect((await service.week(0)).week?.ticked).toEqual(["post"]);
  expect((await service.week(1)).week?.ticked).toEqual([]);
  expect(await service.week(2)).toEqual({ week: null });
  expect(await service.week(7)).toEqual({ week: null });
});
it("lists the pages from the start in order and opens one by name", async () => {
  const page = (slug: string, position: number) => ({
    slug,
    position,
    title: slug,
    summary: "s",
    intro: "i",
    isDraft: true,
    photo: null,
    sections: [],
  });
  const service = weeksService(
    { listOpen: async () => [] },
    memoryTicks(),
    { list: async () => [page("rescue-card", 2), page("starter-list", 1)] },
    aMember,
    () => now,
  );
  expect((await service.startPages()).map((p) => p.slug)).toEqual([
    "starter-list",
    "rescue-card",
  ]);
  expect((await service.startPage("rescue-card")).page?.position).toBe(2);
  expect(await service.startPage("nothing-here")).toEqual({ page: null });
});
it("refuses the week's content to anyone signed in without a membership", async () => {
  const service = weeksService(
    { listOpen: async () => [openWeek] },
    memoryTicks(),
    noPages,
    notAMember,
    () => now,
  );
  await expect(service.thisWeek()).rejects.toThrow("NOT_A_MEMBER");
  await expect(service.pastWeeks()).rejects.toThrow("NOT_A_MEMBER");
  await expect(service.week(1)).rejects.toThrow("NOT_A_MEMBER");
  await expect(service.startPages()).rejects.toThrow("NOT_A_MEMBER");
  await expect(service.startPage("rescue-card")).rejects.toThrow(
    "NOT_A_MEMBER",
  );
  await expect(service.tick(openWeek.id, "recipe", true)).rejects.toThrow(
    "NOT_A_MEMBER",
  );
});
