import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  FounderWeekStore,
  WeekPhotoStore,
} from "../application/publishing";
import type {
  StartPageStore,
  TickStore,
  WeekStore,
} from "../application/service";
import {
  startPageOutput,
  weekOutput,
  weekThing,
} from "../../../../../../packages/contracts/src";
const weekColumns =
  "id, number, title, is_test, is_draft, opens_at, recipe, video, post";
export function weekStore(client: SupabaseClient): WeekStore {
  return {
    async listOpen() {
      const { data, error } = await client
        .from("weeks")
        .select(weekColumns)
        .lte("opens_at", new Date().toISOString())
        .order("opens_at", { ascending: false })
        .limit(200);
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      return data.map((row) =>
        weekOutput.omit({ ticked: true }).parse({
          id: row.id,
          number: row.number,
          title: row.title,
          isTest: row.is_test,
          isDraft: row.is_draft,
          opensAt: row.opens_at,
          recipe: row.recipe,
          video: row.video,
          post: row.post,
        }),
      );
    },
  };
}
export function tickStore(client: SupabaseClient, actorId: string): TickStore {
  return {
    async listMine(weekIds) {
      if (!weekIds.length) return [];
      const { data, error } = await client
        .from("ticks")
        .select("week_id, thing")
        .eq("member_id", actorId)
        .in("week_id", weekIds);
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      return data.map((row) => ({
        weekId: row.week_id,
        thing: weekThing.parse(row.thing),
      }));
    },
    async add(weekId, thing) {
      const { error } = await client
        .from("ticks")
        .upsert(
          { member_id: actorId, week_id: weekId, thing },
          { onConflict: "member_id,week_id,thing", ignoreDuplicates: true },
        );
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
    },
    async remove(weekId, thing) {
      const { error } = await client
        .from("ticks")
        .delete()
        .eq("member_id", actorId)
        .eq("week_id", weekId)
        .eq("thing", thing);
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
    },
  };
}
export function startPageStore(client: SupabaseClient): StartPageStore {
  return {
    async list() {
      const { data, error } = await client
        .from("start_pages")
        .select(
          "slug, position, title, summary, intro, is_draft, photo, sections",
        )
        .order("position");
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      return data.map((row) => ({
        position: row.position,
        ...startPageOutput.parse({
          slug: row.slug,
          title: row.title,
          summary: row.summary,
          intro: row.intro,
          isDraft: row.is_draft,
          photo: row.photo,
          sections: row.sections,
        }),
      }));
    },
  };
}
/** Every week, scheduled ones too. The store's row rules give them to the founder only. */
export function founderWeekStore(client: SupabaseClient): FounderWeekStore {
  return {
    async listAll() {
      const { data, error } = await client
        .from("weeks")
        .select(
          "id, number, title, is_test, opens_at, recipe_title:recipe->>title",
        )
        .order("opens_at", { ascending: false })
        .limit(500);
      if (error) throw new Error("DEPENDENCY_UNAVAILABLE");
      return (
        data as unknown as {
          id: string;
          number: number;
          title: string;
          is_test: boolean;
          opens_at: string;
          recipe_title: string | null;
        }[]
      ).map((row) => ({
        id: row.id,
        number: row.number,
        title: row.title,
        isTest: row.is_test,
        opensAt: row.opens_at,
        recipeTitle: row.recipe_title ?? "",
      }));
    },
    async add(week) {
      const { error } = await client.from("weeks").insert({
        id: week.id,
        number: week.number,
        title: week.title,
        opens_at: week.opensAt,
        recipe: week.recipe,
        video: week.video,
        post: week.post,
      });
      if (!error) return;
      if (error.code === "23505")
        throw new Error(
          error.message.includes("number") ? "NUMBER_TAKEN" : "DUPLICATE",
        );
      if (error.code === "42501") throw new Error("NOT_FOUNDER");
      throw new Error("DEPENDENCY_UNAVAILABLE");
    },
  };
}
/** Recipe photos: private files, given out only through the app (the store's rules decide who). */
export function weekPhotoStore(client: SupabaseClient): WeekPhotoStore {
  const bucket = client.storage.from("week-photos");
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
      if (error) throw new Error("NOT_FOUND");
      return data;
    },
  };
}
