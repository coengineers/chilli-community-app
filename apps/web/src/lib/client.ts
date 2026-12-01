import { createClient } from "@supabase/supabase-js";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { z } from "zod";
import { queryClient } from "./session";
import type { AppRouter } from "../../../api/src/transport/router";
const publicConfig = z.object({
  url: z.string().url(),
  publishableKey: z.string().min(20),
  local: z.boolean(),
});
const response = await fetch("/api/config");
if (!response.ok)
  throw new Error("The app cannot connect. Please refresh in a moment.");
export const config = publicConfig.parse(await response.json());
// An old or used sign-in link returns here with an error in the address. Note it, then tidy the address.
export const signInLinkProblem = /(^|[#&?])error_code=/.test(
  location.hash + location.search,
);
if (signInLinkProblem) history.replaceState(null, "", location.pathname);
export const auth = createClient(config.url, config.publishableKey);
export const api = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: "/api/trpc",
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
  const response = await fetch("/api" + path, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: "Bearer " + (data.session?.access_token ?? ""),
    },
  });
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
