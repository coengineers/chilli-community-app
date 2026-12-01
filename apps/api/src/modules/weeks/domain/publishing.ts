// Rules for the founder adding next week. No network, storage or screens here.
import type { Post, Recipe, Video } from "./week";

/** What the founder types for a new week, before it is checked. */
export interface WeekDraft {
  recipe: {
    title: string;
    intro: string;
    photoAlt: string;
    time: string;
    makes: string;
    ingredients: string;
    method: string;
  };
  video: { title: string; length: string; address: string; captions: string };
  post: { title: string; job: string; from: string };
  opensAt: string;
}

/** Everything a week needs, in the order the form asks for it, named as the founder sees it. */
const needed: [string, (d: WeekDraft, photo: boolean) => boolean][] = [
  ["the recipe's title", (d) => !!d.recipe.title.trim()],
  ["the line under the recipe's title", (d) => !!d.recipe.intro.trim()],
  ["the recipe photo", (_d, photo) => photo],
  ["what the photo shows", (d) => !!d.recipe.photoAlt.trim()],
  ["the time it takes", (d) => !!d.recipe.time.trim()],
  ["what it makes", (d) => !!d.recipe.makes.trim()],
  ["the ingredients", (d) => lines(d.recipe.ingredients).length > 0],
  ["the method", (d) => lines(d.recipe.method).length > 0],
  ["the video's title", (d) => !!d.video.title.trim()],
  ["how long the video is", (d) => !!d.video.length.trim()],
  ["the video's address", (d) => !!d.video.address.trim()],
  ["the captions file", (d) => !!d.video.captions.trim()],
  ["the challenge post's title", (d) => !!d.post.title.trim()],
  ["the week's job", (d) => !!d.post.job.trim()],
  ["who it is from", (d) => !!d.post.from.trim()],
  ["the opening time", (d) => !!d.opensAt.trim()],
];

/** The names of everything still missing; empty when the week is complete. */
export function missingParts(draft: WeekDraft, hasPhoto: boolean): string[] {
  return needed.filter(([, ok]) => !ok(draft, hasPhoto)).map(([name]) => name);
}

/** "Add these before saving: the video's address and the opening time." */
export function missingMessage(missing: string[]): string {
  if (!missing.length) return "";
  const list =
    missing.length === 1
      ? missing[0]
      : missing.slice(0, -1).join(", ") + " and " + missing[missing.length - 1];
  return "Add these before saving: " + list + ".";
}

/** One item per line, blank lines dropped. */
export function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Where a video can be kept: a secure web address, or a file served with the app's own pages. */
export function isVideoAddress(address: string): boolean {
  const value = address.trim();
  if (/^\/[a-z0-9][a-z0-9/._-]*$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
export function videoType(address: string): "video/mp4" | "video/webm" {
  return /\.webm($|\?)/i.test(address) ? "video/webm" : "video/mp4";
}

/** Captions from a .vtt or .srt file, as WebVTT. Null when the file is not captions. */
export function captionsFrom(text: string): string | null {
  const clean = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n").trim();
  if (clean.length > 50_000) return null;
  const cue =
    /\d{1,2}:\d{2}(:\d{2})?[.,]\d{3}\s+-->\s+\d{1,2}:\d{2}(:\d{2})?[.,]\d{3}/;
  if (!cue.test(clean)) return null;
  if (/^WEBVTT/.test(clean)) return clean + "\n";
  // SubRip (.srt): the same cues with commas in the times.
  const body = clean.replace(
    /(\d{1,2}:\d{2}:\d{2}),(\d{3})/g,
    (_m, time: string, ms: string) => time + "." + ms,
  );
  return "WEBVTT\n\n" + body + "\n";
}

/** A week may be scheduled from now on: an opening time already past is refused. */
export function isFutureOpening(opensAt: string, now: Date): boolean {
  const time = Date.parse(opensAt);
  return Number.isFinite(time) && time > now.getTime() - 60_000;
}

/** The next week's number: one more than the highest so far. */
export function nextNumber(numbers: number[]): number {
  return numbers.length ? Math.max(...numbers) + 1 : 1;
}

/** Turns a complete draft into the week members will see. */
export function weekFrom(
  draft: WeekDraft,
  photoSrc: string,
  captions: string,
): { recipe: Recipe; video: Video; post: Post } {
  const t = (s: string) => s.trim();
  return {
    recipe: {
      title: t(draft.recipe.title),
      intro: t(draft.recipe.intro),
      photo: {
        src: photoSrc,
        alt: t(draft.recipe.photoAlt),
        illustrative: false,
      },
      time: t(draft.recipe.time),
      makes: t(draft.recipe.makes),
      ingredients: lines(draft.recipe.ingredients),
      method: lines(draft.recipe.method),
      notes: [],
    },
    video: {
      title: t(draft.video.title),
      length: t(draft.video.length),
      sources: [
        { src: t(draft.video.address), type: videoType(draft.video.address) },
      ],
      captionsText: captions,
      practice: false,
    },
    post: {
      title: t(draft.post.title),
      job: t(draft.post.job),
      from: t(draft.post.from),
    },
  };
}

/** The base app's limit for a file: 2 MB. */
export const maxPhotoBytes = 2 * 1024 * 1024;
/** A JPG, PNG or WebP photo, by its first bytes as well as its name. */
export function looksLikePhoto(bytes: Uint8Array, type: string): boolean {
  const starts = (...values: number[]) =>
    values.every((v, i) => bytes[i] === v);
  if (type === "image/jpeg") return starts(0xff, 0xd8, 0xff);
  if (type === "image/png")
    return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (type === "image/webp")
    return (
      starts(0x52, 0x49, 0x46, 0x46) &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    );
  return false;
}
