import { createClient } from "@supabase/supabase-js";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { z } from "zod";
import { queryClient } from "./session";
import type { AppRouter } from "../../../api/src/transport/router";
import { brand } from "../brand";
import { notOpenYet } from "../../../../packages/contracts/src";
const publicConfig = z.object({
  url: z.string().url(),
  publishableKey: z.string().min(20),
  local: z.boolean(),
  joining: z.enum(["closed", "open"]),
  livePayments: z.boolean(),
  demo: z.boolean().default(false),
});
const response = await fetch("/api/config");
if (!response.ok) {
  const answer = z
    .object({ state: z.string() })
    .safeParse(await response.json().catch(() => null));
  throw new Error(
    answer.success && answer.data.state === notOpenYet.state
      ? notOpenYet.state
      : "The app cannot connect. Please refresh in a moment.",
  );
}
export const config = publicConfig.parse(await response.json());
// An old or used sign-in link returns here with an error in the address. Note it, then tidy the address.
export const signInLinkProblem = /(^|[#&?])error_code=/.test(
  location.hash + location.search,
);
if (signInLinkProblem) history.replaceState(null, "", location.pathname);
export const auth = createClient(config.url, config.publishableKey);
/**
 * The demo's made-up story starts on Monday 16 November 2026, but the database hides weeks that have not
 * opened, so the demo's data is stored 77 days earlier and every date it shows moves forward by 77 days.
 */
export const demoDateShiftDays = 77;
/** A stored date as a member sees it: moved into the demo's story in the public demo, untouched elsewhere. */
export function shownDate(value: string | number | Date): Date {
  const date = new Date(value);
  if (config.demo) date.setUTCDate(date.getUTCDate() + demoDateShiftDays);
  return date;
}
/** The founder's first name as members see it: Priya, as in the plan, in the demo and outside it. */
export const founderName = brand.founderName;
/** The public demo refused a change: the page shows its "nothing is saved" message. */
export const demoRefusedEvent = "chilli-demo-refused";
export function noteDemoRefusal(response: Response) {
  if (response.status === 403 && response.headers.get("X-Demo-Refused"))
    window.dispatchEvent(new Event(demoRefusedEvent));
  return response;
}
export const api = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: "/api/trpc",
      fetch: async (input, init) => noteDemoRefusal(await fetch(input, init)),
      async headers() {
        const { data } = await auth.auth.getSession();
        return data.session
          ? { Authorization: "Bearer " + data.session.access_token }
          : {};
      },
    }),
  ],
});
export async function privateRequest(path: string, options: RequestInit = {}) {
  const { data } = await auth.auth.getSession();
  const response = noteDemoRefusal(
    await fetch("/api" + path, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: "Bearer " + (data.session?.access_token ?? ""),
      },
    }),
  );
  if (!response.ok) {
    const payload = z
      .object({ error: z.string() })
      .safeParse(await response.json().catch(() => null));
    throw new Error(
      payload.success
        ? payload.data.error
        : "We could not complete that request. Please try again.",
    );
  }
  return response;
}
/** True when the app refused the request because the member's sign-in has run out. */
export function sessionEnded(error: unknown): boolean {
  const failure = error as {
    meta?: { response?: { status?: number } };
    data?: { httpStatus?: number };
  } | null;
  return (
    failure?.meta?.response?.status === 401 || failure?.data?.httpStatus === 401
  );
}
/** Clears the ended sign-in on this device, which returns the member to the sign-in page. */
export async function signInAgain() {
  await auth.auth.signOut({ scope: "local" });
  queryClient.clear();
}
