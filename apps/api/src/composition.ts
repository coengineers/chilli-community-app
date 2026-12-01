import { createClient } from "@supabase/supabase-js";
import type { Configuration } from "../../../packages/config/src";
import { accountService } from "./modules/account/application/service";
import { profileRepository } from "./modules/account/infrastructure/supabase";
import { filesService } from "./modules/files/application/service";
import { fileStore } from "./modules/files/infrastructure/supabase";
import { weeksService } from "./modules/weeks/application/service";
import {
  gumroadDesk,
  membersService,
} from "./modules/members/application/service";
import {
  accessStore,
  gumroadConnection,
  memberList,
  notificationDesk,
} from "./modules/members/infrastructure/supabase";
import { publishingService } from "./modules/weeks/application/publishing";
import { challengeService } from "./modules/challenge/application/service";
import {
  chilliStore,
  memberStore,
  nameStore,
  photoStore,
  postStore,
  replyStore,
} from "./modules/challenge/infrastructure/supabase";
import {
  founderWeekStore,
  weekPhotoStore,
  startPageStore,
  tickStore,
  weekStore,
} from "./modules/weeks/infrastructure/supabase";
export async function services(config: Configuration, token: string) {
  const client = createClient(
    config.SUPABASE_URL,
    config.SUPABASE_PUBLISHABLE_KEY,
    {
      global: {
        headers: { Authorization: "Bearer " + token },
        fetch: (input, init) =>
          fetch(input, { ...init, signal: AbortSignal.timeout(8000) }),
      },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const { data, error } = await client.auth.getUser(token);
  if (
    error &&
    ((error.status ?? 0) >= 500 || error.name === "AuthRetryableFetchError")
  )
    throw new Error("DEPENDENCY_UNAVAILABLE");
  if (error || !data.user) throw new Error("UNAUTHENTICATED");
  const access = accessStore(client);
  const demo =
    Boolean(config.DEMO_EMAIL) &&
    data.user.email?.toLowerCase() === config.DEMO_EMAIL?.toLowerCase();
  return {
    demo,
    userId: data.user.id,
    emailConfirmed: Boolean(data.user.email_confirmed_at),
    members: membersService(
      access,
      memberList(client),
      gumroadConnection(client),
    ),
    publishing: publishingService(
      access,
      founderWeekStore(client),
      weekPhotoStore(client),
    ),
    account: accountService(profileRepository(client, data.user.id)),
    files: filesService(fileStore(client, data.user.id)),
    weeks: weeksService(
      weekStore(client),
      tickStore(client, data.user.id),
      startPageStore(client),
      access,
    ),
    challenge: challengeService(
      data.user.id,
      memberStore(client),
      postStore(client, data.user.id),
      nameStore(client),
      photoStore(client),
      chilliStore(client, data.user.id),
      replyStore(client),
    ),
  };
}
export type Services = Awaited<ReturnType<typeof services>>;
/**
 * Gumroad's sale notification arrives with no sign-in. It uses the public key only; the store
 * checks the private part of the address and Chilli's product itself. Gumroad waits 5 seconds.
 */
export function gumroadServices(config: Configuration) {
  const client = createClient(
    config.SUPABASE_URL,
    config.SUPABASE_PUBLISHABLE_KEY,
    {
      global: {
        fetch: (input, init) =>
          fetch(input, { ...init, signal: AbortSignal.timeout(4000) }),
      },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  return { gumroad: gumroadDesk(notificationDesk(client)) };
}
