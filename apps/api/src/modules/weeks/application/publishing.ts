import {
  arrangeWeeks,
  type Post,
  type Recipe,
  type Video,
} from "../domain/week";
import {
  captionsFrom,
  isFutureOpening,
  isVideoAddress,
  looksLikePhoto,
  maxPhotoBytes,
  missingParts,
  nextNumber,
  weekFrom,
  type WeekDraft,
} from "../domain/publishing";
import type { AccessCheck } from "./service";
/** A week as the founder’s area lists it. */
export interface WeekSummary {
  id: string;
  number: number;
  title: string;
  isTest: boolean;
  opensAt: string;
  recipeTitle: string;
}
/** Every week, scheduled ones too: the store gives them to the founder only, and adds them for the founder only. */
export interface FounderWeekStore {
  listAll(): Promise<WeekSummary[]>;
  /** Adds a week. "DUPLICATE" when that week id is already kept; "NUMBER_TAKEN" when the number is. */
  add(week: {
    id: string;
    number: number;
    title: string;
    opensAt: string;
    recipe: Recipe;
    video: Video;
    post: Post;
  }): Promise<void>;
}
/** The week's recipe photo: private, given out through the app only. */
export interface WeekPhotoStore {
  /** Keeps a photo; saving the same photo again is not an error. */
  save(path: string, bytes: Uint8Array, type: string): Promise<void>;
  load(path: string): Promise<Blob>;
}
/** A plain reason a week was not saved, with the words the founder sees. */
export class WeekProblem extends Error {
  constructor(
    readonly kind:
      | "MISSING"
      | "NOT_A_PHOTO"
      | "TOO_BIG"
      | "NOT_CAPTIONS"
      | "NOT_A_VIDEO_ADDRESS"
      | "PAST",
    readonly missing: string[] = [],
  ) {
    super(kind);
  }
}
export const photoPathFor = (weekId: string) => weekId + "/recipe";
export function publishingService(
  access: AccessCheck,
  weeks: FounderWeekStore,
  photos: WeekPhotoStore,
  now: () => Date = () => new Date(),
) {
  async function mustBeFounder() {
    if (!(await access.mine()).founder) throw new Error("NOT_FOUNDER");
  }
  return {
    /** Every week, newest first, with whether it is scheduled, this week or in Past weeks. */
    async weeks() {
      await mustBeFounder();
      const all = await weeks.listAll();
      const at = now();
      const { current } = arrangeWeeks(all, at);
      return [...all]
        .sort(
          (a, b) =>
            Date.parse(b.opensAt) - Date.parse(a.opensAt) ||
            b.number - a.number,
        )
        .map((week) => ({
          ...week,
          status:
            Date.parse(week.opensAt) > at.getTime()
              ? ("scheduled" as const)
              : week.id === current?.id
                ? ("this-week" as const)
                : ("past" as const),
        }));
    },
    /** Adds next week and schedules it. Sending the same week again keeps it once. */
    async schedule(input: {
      id: string;
      draft: WeekDraft;
      photo: { bytes: Uint8Array; type: string } | null;
    }) {
      await mustBeFounder();
      const { id, draft, photo } = input;
      const missing = missingParts(
        draft,
        !!photo && photo.bytes.byteLength > 0,
      );
      if (missing.length) throw new WeekProblem("MISSING", missing);
      if (!photo || !looksLikePhoto(photo.bytes, photo.type))
        throw new WeekProblem("NOT_A_PHOTO");
      if (photo.bytes.byteLength > maxPhotoBytes)
        throw new WeekProblem("TOO_BIG");
      if (!isVideoAddress(draft.video.address))
        throw new WeekProblem("NOT_A_VIDEO_ADDRESS");
      const captions = captionsFrom(draft.video.captions);
      if (!captions) throw new WeekProblem("NOT_CAPTIONS");
      if (!isFutureOpening(draft.opensAt, now())) throw new WeekProblem("PAST");
      const all = await weeks.listAll();
      const kept = all.find((w) => w.id === id);
      if (kept) return { id, number: kept.number, opensAt: kept.opensAt };
      await photos.save(photoPathFor(id), photo.bytes, photo.type);
      const content = weekFrom(draft, "/api/weeks/" + id + "/photo", captions);
      const opensAt = new Date(draft.opensAt).toISOString();
      let number = nextNumber(all.map((w) => w.number));
      for (let attempt = 0; ; attempt += 1) {
        try {
          await weeks.add({
            id,
            number,
            title: "Week " + number,
            opensAt,
            ...content,
          });
          return { id, number, opensAt };
        } catch (error) {
          const why = error instanceof Error ? error.message : "";
          if (why === "DUPLICATE") {
            const again = (await weeks.listAll()).find((w) => w.id === id);
            if (again)
              return { id, number: again.number, opensAt: again.opensAt };
          }
          if (why !== "NUMBER_TAKEN" || attempt >= 2) throw error;
          number = nextNumber((await weeks.listAll()).map((w) => w.number));
        }
      }
    },
    /** A week's recipe photo, for members once it has opened and for the founder (the store's rules). */
    async photo(weekId: string) {
      const who = await access.mine();
      if (!who.member && !who.founder) throw new Error("NOT_A_MEMBER");
      return photos.load(photoPathFor(weekId));
    },
  };
}
