// Rules for the weeks members see. No network, storage or screens here.
export interface Recipe {
  title: string;
  intro: string;
  /** Practice photos are Illustrative; the founder’s own are not labelled. */
  photo: { src: string; alt: string; illustrative?: boolean };
  time: string;
  makes: string;
  ingredients: string[];
  method: string[];
  notes: { heading: string; text: string }[];
}
export interface Video {
  title: string;
  length: string;
  poster?: string;
  /** A file served with the app's pages, or where the founder keeps the video (https). */
  sources: { src: string; type: "video/webm" | "video/mp4" }[];
  /** Captions as a file served with the app's pages, or as WebVTT text the founder added. */
  captions?: string;
  captionsText?: string;
  practice: boolean;
}
export interface Post {
  title: string;
  job: string;
  from: string;
}
export interface WeekRecord {
  id: string;
  number: number;
  title: string;
  isTest: boolean;
  isDraft: boolean;
  opensAt: string;
  recipe: Recipe;
  video: Video;
  post: Post;
}
/** A member sees a week only once it has opened. */
export function hasOpened(week: { opensAt: string }, now: Date): boolean {
  const opens = Date.parse(week.opensAt);
  return Number.isFinite(opens) && opens <= now.getTime();
}
/** Newest first: the latest week that has opened is This week; every earlier open week is a past week. */
export function arrangeWeeks<T extends { opensAt: string; number: number }>(
  weeks: T[],
  now: Date,
): { current: T | null; past: T[] } {
  const open = weeks
    .filter((week) => hasOpened(week, now))
    .sort(
      (a, b) =>
        Date.parse(b.opensAt) - Date.parse(a.opensAt) || b.number - a.number,
    );
  return { current: open[0] ?? null, past: open.slice(1) };
}
/** The week's three things a member can tick off. */
export const weekThings = ["recipe", "video", "post"] as const;
export type WeekThing = (typeof weekThings)[number];
export function isWeekThing(value: string): value is WeekThing {
  return (weekThings as readonly string[]).includes(value);
}
/** One tick per thing: ticking twice leaves one tick, and only the three things count. */
export function tickedThings(ticked: readonly string[]): WeekThing[] {
  return weekThings.filter((thing) => ticked.includes(thing));
}
export function doneCount(ticked: readonly string[]): number {
  return tickedThings(ticked).length;
}
/** A page every member has from the start, such as the rescue card. */
export interface StartPageRecord {
  slug: string;
  position: number;
  title: string;
  summary: string;
  intro: string;
  isDraft: boolean;
  photo: { src: string; alt: string } | null;
  sections: { heading: string; items?: string[]; text?: string[] }[];
}
