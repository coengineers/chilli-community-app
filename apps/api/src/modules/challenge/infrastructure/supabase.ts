import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ChilliStore,
  MemberStore,
  NameStore,
  PhotoStore,
  PostStore,
} from "../application/service";
import { photoTypes, type PhotoType } from "../domain/post";
export function memberStore(
  client: SupabaseClient,
  actorId: string,
): MemberStore {
  return {
    async isMember() {
      const { data, error } = await client
        .from("members")
        .select("member_id")
        .eq("member_id", actorId)
        .maybeSingle();
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      return data !== null;
    },
  };
}
const postColumns = "id, week_id, author_id, caption, photo_type, created_at";
type PostRow = {
  id: string;
  week_id: string;
  author_id: string;
  caption: string;
  photo_type: string;
  created_at: string;
};
export function toPost(row: PostRow) {
  if (!(photoTypes as readonly string[]).includes(row.photo_type))
    throw new Error("DEPENDENCY_UNAVAILABLE");
  return {
    id: row.id,
    weekId: row.week_id,
    authorId: row.author_id,
    caption: row.caption,
    photoType: row.photo_type as PhotoType,
    createdAt: row.created_at,
  };
}
export function postStore(client: SupabaseClient, actorId: string): PostStore {
  return {
    removeMine: removeMine(client, actorId),
    async listForWeek(weekId) {
      const { data, error } = await client
        .from("challenge_posts")
        .select(postColumns)
        .eq("week_id", weekId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      return (data as PostRow[]).map(toPost);
    },
    async find(postId) {
      const { data, error } = await client
        .from("challenge_posts")
        .select(postColumns + ", photo_path")
        .eq("id", postId)
        .maybeSingle();
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      if (!data) return null;
      const row = data as unknown as PostRow & { photo_path: string };
      return { ...toPost(row), photoPath: row.photo_path };
    },
    async add(post) {
      const { error } = await client.from("challenge_posts").insert({
        id: post.id,
        week_id: post.weekId,
        caption: post.caption,
        photo_path: post.photoPath,
        photo_type: post.photoType,
      });
      if (!error) return;
      if (error.code === "23505") throw new Error("DUPLICATE");
      // Row rules refuse a week that has not opened, or someone not on the member list.
      if (error.code === "42501") throw new Error("REFUSED");
      throw new Error("DEPENDENCY_UNAVAILABLE");
    },
  };
}
export function removeMine(client: SupabaseClient, actorId: string) {
  return async (postId: string) => {
    const { error } = await client
      .from("challenge_posts")
      .delete()
      .eq("id", postId)
      .eq("author_id", actorId);
    if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
  };
}
export function nameStore(client: SupabaseClient): NameStore {
  return {
    async namesFor(memberIds) {
      if (!memberIds.length) return new Map();
      const { data, error } = await client
        .from("profiles")
        .select("id, display_name")
        .in("id", memberIds);
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      return new Map(data.map((row) => [row.id, row.display_name]));
    },
  };
}
export function photoStore(client: SupabaseClient): PhotoStore {
  const bucket = client.storage.from("challenge-photos");
  return {
    async save(path, bytes, type) {
      const { error } = await bucket.upload(path, bytes, {
        contentType: type,
        upsert: false,
      });
      if (error && !error.message.includes("already exists"))
        throw new Error("DEPENDENCY_UNAVAILABLE");
    },
    async load(path) {
      const { data, error } = await bucket.download(path);
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      return data;
    },
    async remove(path) {
      const { error } = await bucket.remove([path]);
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
    },
  };
}
export function chilliStore(
  client: SupabaseClient,
  actorId: string,
): ChilliStore {
  return {
    async counts(postIds) {
      if (!postIds.length) return new Map();
      const { data, error } = await client.rpc("chilli_counts", {
        post_ids: postIds,
      });
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      return new Map(
        (data as { post_id: string; chillies: number }[]).map((row) => [
          row.post_id,
          row.chillies,
        ]),
      );
    },
    async mine(postIds) {
      if (!postIds.length) return new Set();
      const { data, error } = await client
        .from("chillies")
        .select("post_id")
        .eq("member_id", actorId)
        .in("post_id", postIds);
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      return new Set(data.map((row) => row.post_id as string));
    },
    async give(postId) {
      const { error } = await client
        .from("chillies")
        .upsert(
          { post_id: postId },
          { onConflict: "post_id,member_id", ignoreDuplicates: true },
        );
      if (!error) return;
      if (error.code === "42501") throw new Error("REFUSED");
      throw new Error("DEPENDENCY_UNAVAILABLE");
    },
    async takeBack(postId) {
      const { error } = await client
        .from("chillies")
        .delete()
        .eq("member_id", actorId)
        .eq("post_id", postId);
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
    },
  };
}
