import { expect, it } from "vitest";
import {
  captionsFrom,
  isFutureOpening,
  isVideoAddress,
  missingMessage,
  missingParts,
  nextNumber,
  weekFrom,
  type WeekDraft,
} from "../../apps/api/src/modules/weeks/domain/publishing";
import {
  publishingService,
  type WeekSummary,
} from "../../apps/api/src/modules/weeks/application/publishing";
import { weekOutput } from "../../packages/contracts/src";
const now = new Date("2026-10-01T09:00:00Z");
const vtt = "WEBVTT\n\n1\n00:00:00.500 --> 00:00:03.000\nPractice words.\n";
function draft(change: Partial<WeekDraft> = {}): WeekDraft {
  return {
    recipe: {
      title: "Practice recipe",
      intro: "A practice line.",
      photoAlt: "A practice photo.",
      time: "20 minutes",
      makes: "2 bowls",
      ingredients: "2 chillies\n\n1 onion\n",
      method: "Chop.\nCook.",
    },
    video: {
      title: "Practice video",
      length: "3 minutes",
      address: "https://video.example/practice.mp4",
      captions: vtt,
    },
    post: { title: "Practice post", job: "A practice job.", from: "the founder" },
    opensAt: "2026-10-08T09:00:00Z",
    ...change,
  };
}
const photo = {
  bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]),
  type: "image/jpeg",
};
const founder = { mine: async () => ({ member: true, founder: true }) };
function memoryWeeks() {
  const rows: (WeekSummary & { opensAt: string })[] = [
    {
      id: "00000000-0000-4000-8000-000000000001",
      number: 1,
      title: "Week 1",
      isTest: false,
      opensAt: "2026-09-30T09:00:00Z",
      recipeTitle: "Chilli oil",
    },
  ];
  let adds = 0;
  return {
    rows,
    adds: () => adds,
    listAll: async () => rows,
    add: async (week: {
      id: string;
      number: number;
      title: string;
      opensAt: string;
      recipe: { title: string };
    }) => {
      adds += 1;
      if (rows.some((r) => r.id === week.id)) throw new Error("DUPLICATE");
      if (rows.some((r) => r.number === week.number))
        throw new Error("NUMBER_TAKEN");
      rows.push({
        id: week.id,
        number: week.number,
        title: week.title,
        isTest: false,
        opensAt: week.opensAt,
        recipeTitle: week.recipe.title,
      });
    },
  };
}
const photos = { save: async () => undefined, load: async () => new Blob() };
it("names everything missing, in the form's order", () => {
  const missing = missingParts(
    draft({
      video: { title: "V", length: "1", address: "", captions: "" },
      opensAt: "",
    }),
    true,
  );
  expect(missing).toEqual([
    "the video's address",
    "the captions file",
    "the opening time",
  ]);
  expect(missingMessage(missing)).toBe(
    "Add these before saving: the video's address, the captions file and the opening time.",
  );
  expect(missingParts(draft(), false)).toEqual(["the recipe photo"]);
  expect(missingParts(draft(), true)).toEqual([]);
});
it("takes captions from a .vtt or an .srt file, and nothing else", () => {
  expect(captionsFrom(vtt)).toBe(vtt);
  expect(
    captionsFrom("1\r\n00:00:00,500 --> 00:00:03,000\r\nPractice words.\r\n"),
  ).toBe("WEBVTT\n\n1\n00:00:00.500 --> 00:00:03.000\nPractice words.\n");
  expect(captionsFrom("Just some words")).toBeNull();
  expect(captionsFrom("ÿØÿ binary")).toBeNull();
});
it("knows where a video can be kept", () => {
  expect(isVideoAddress("https://video.example/week-2.mp4")).toBe(true);
  expect(isVideoAddress("/weeks/practice-video.mp4")).toBe(true);
  expect(isVideoAddress("http://video.example/week-2.mp4")).toBe(false);
  expect(isVideoAddress("javascript:alert(1)")).toBe(false);
  expect(isVideoAddress("https://placeholder-user:REPLACE_WITH_FIXTURE@example.test/v.mp4")).toBe(false);
  expect(isVideoAddress("//video.example/v.mp4")).toBe(false);
});
it("schedules from now on and numbers the next week", () => {
  expect(isFutureOpening("2026-10-01T09:05:00Z", now)).toBe(true);
  expect(isFutureOpening("2026-09-30T09:00:00Z", now)).toBe(false);
  expect(isFutureOpening("not a time", now)).toBe(false);
  expect(nextNumber([0, 1, 4])).toBe(5);
  expect(nextNumber([])).toBe(1);
});
it("turns a draft into a week members can be sent", () => {
  const week = weekFrom(draft(), "/api/weeks/abc/photo", vtt);
  expect(week.recipe.ingredients).toEqual(["2 chillies", "1 onion"]);
  expect(week.recipe.photo.illustrative).toBe(false);
  expect(
    weekOutput.omit({ ticked: true }).safeParse({
      id: "00000000-0000-4000-8000-000000000002",
      number: 2,
      title: "Week 2",
      isTest: false,
      isDraft: false,
      opensAt: "2026-10-08T09:00:00Z",
      ...weekFrom(
        draft(),
        "/api/weeks/00000000-0000-4000-8000-000000000002/photo",
        vtt,
      ),
    }).success,
  ).toBe(true);
});
it("schedules a week once for the founder only, with the next number", async () => {
  const weeks = memoryWeeks();
  const member = publishingService(
    { mine: async () => ({ member: true, founder: false }) },
    weeks,
    photos,
    () => now,
  );
  const id = "00000000-0000-4000-8000-000000000009";
  await expect(member.schedule({ id, draft: draft(), photo })).rejects.toThrow(
    "NOT_FOUNDER",
  );
  const service = publishingService(founder, weeks, photos, () => now);
  const first = await service.schedule({ id, draft: draft(), photo });
  const again = await service.schedule({ id, draft: draft(), photo });
  expect(first).toEqual(again);
  expect(first.number).toBe(2);
  expect(weeks.rows).toHaveLength(2);
  expect(weeks.adds()).toBe(1);
  expect((await service.weeks())[0]).toMatchObject({
    number: 2,
    status: "scheduled",
  });
});
it("refuses a week with something wrong, and keeps nothing", async () => {
  const weeks = memoryWeeks();
  const service = publishingService(founder, weeks, photos, () => now);
  const id = "00000000-0000-4000-8000-000000000010";
  const tries: [Parameters<typeof service.schedule>[0], string][] = [
    [{ id, draft: draft({ opensAt: "" }), photo }, "MISSING"],
    [{ id, draft: draft(), photo: null }, "MISSING"],
    [
      {
        id,
        draft: draft(),
        photo: { bytes: new Uint8Array([37, 80]), type: "image/jpeg" },
      },
      "NOT_A_PHOTO",
    ],
    [
      {
        id,
        draft: draft({ video: { ...draft().video, captions: "Just words" } }),
        photo,
      },
      "NOT_CAPTIONS",
    ],
    [
      {
        id,
        draft: draft({
          video: { ...draft().video, address: "http://x.example" },
        }),
        photo,
      },
      "NOT_A_VIDEO_ADDRESS",
    ],
    [{ id, draft: draft({ opensAt: "2026-09-01T09:00:00Z" }), photo }, "PAST"],
  ];
  for (const [input, why] of tries)
    await expect(service.schedule(input)).rejects.toThrow(why);
  expect(weeks.adds()).toBe(0);
});
