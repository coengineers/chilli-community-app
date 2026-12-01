import type { SupabaseClient } from "@supabase/supabase-js";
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
