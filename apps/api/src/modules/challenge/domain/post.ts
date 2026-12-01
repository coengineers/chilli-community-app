// Rules for the week's challenge posts. No network, storage or screens here.
export const maxCaptionLength = 280;
export const photoTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export type PhotoType = (typeof photoTypes)[number];
export const maxPhotoBytes = 2 * 1024 * 1024;
export interface PostRecord {
  id: string;
  weekId: string;
  authorId: string;
  caption: string;
  photoType: PhotoType;
  createdAt: string;
}
/** Newest first, so a member's new post is at the top of the week's posts. */
export function newestFirst<T extends { createdAt: string; id: string }>(
  posts: T[],
): T[] {
  return [...posts].sort(
    (a, b) =>
      Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
      b.id.localeCompare(a.id),
  );
}
/** The name shown on a post: the member's display name, or a plain stand-in. */
export function authorName(displayName: string | null | undefined): string {
  const name = displayName?.trim();
  return name ? name : "A Chilli member";
}
/** Where a post's photo is kept: under its week and its member, named after the post. */
export function photoPath(weekId: string, authorId: string, postId: string) {
  return weekId + "/" + authorId + "/" + postId;
}
/** The words on a post: optional, trimmed, at most 280 characters. */
export function cleanCaption(text: string): string {
  const caption = text.trim();
  if (caption.length > maxCaptionLength) throw new Error("REFUSED");
  return caption;
}
export function isPhotoType(type: string): type is PhotoType {
  return (photoTypes as readonly string[]).includes(type);
}
/** True only when the file's first bytes are really a JPG, PNG or WebP photo of that type. */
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
/** A member gives chillies to other members' posts, never their own. */
export function canGiveChilli(post: { authorId: string }, memberId: string) {
  return post.authorId !== memberId;
}
