import { privateRequest } from "../../lib/client";

export function bundledWeekMedia(path: string) {
  return path.startsWith("/weeks/practice-");
}

export async function weekMedia(path: string, signal?: AbortSignal) {
  const url = bundledWeekMedia(path)
    ? "/week-media/" + path.slice("/weeks/".length)
    : path.slice("/api".length);
  return (await privateRequest(url, { signal })).blob();
}
