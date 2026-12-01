import {
  arrangeWeeks,
  hasOpened,
  tickedThings,
  type StartPageRecord,
  type WeekRecord,
  type WeekThing,
} from "../domain/week";
export interface WeekStore {
  /** Weeks this member may see. The store also refuses weeks that have not opened. */
  listOpen(): Promise<WeekRecord[]>;
}
export interface TickRecord {
  weekId: string;
  thing: WeekThing;
}
/** Always the signed-in member's own ticks: the member comes from their sign-in, never from the request. */
export interface TickStore {
  listMine(weekIds: string[]): Promise<TickRecord[]>;
  add(weekId: string, thing: WeekThing): Promise<void>;
  remove(weekId: string, thing: WeekThing): Promise<void>;
}
export interface StartPageStore {
  list(): Promise<StartPageRecord[]>;
}
/** Whether the signed-in person is a member (the week's content) or the founder (the founder’s area). */
export interface AccessCheck {
  mine(): Promise<{ member: boolean; founder: boolean }>;
}
export function weeksService(
  weeks: WeekStore,
  ticks: TickStore,
  pages: StartPageStore,
  access: AccessCheck,
  now: () => Date = () => new Date(),
) {
  /** The week's content is for members only: anyone else is refused, never shown an empty week. */
  async function mustBeMember() {
    if (!(await access.mine()).member) throw new Error("NOT_A_MEMBER");
  }
  const tickedFor = (all: TickRecord[], weekId: string) =>
    tickedThings(all.filter((t) => t.weekId === weekId).map((t) => t.thing));
  return {
    async thisWeek() {
      await mustBeMember();
      const { current } = arrangeWeeks(await weeks.listOpen(), now());
      if (!current) return { week: null };
      const mine = await ticks.listMine([current.id]);
      return { week: { ...current, ticked: tickedFor(mine, current.id) } };
    },
    async pastWeeks() {
      await mustBeMember();
      const { past } = arrangeWeeks(await weeks.listOpen(), now());
      const mine = await ticks.listMine(past.map((w) => w.id));
      return past.map((week) => ({
        number: week.number,
        title: week.title,
        isTest: week.isTest,
        isDraft: week.isDraft,
        recipeTitle: week.recipe.title,
        photo: { src: week.recipe.photo.src, alt: week.recipe.photo.alt },
        done: tickedFor(mine, week.id).length,
      }));
    },
    /** Any week that has opened, by its number; nothing for a week that has not. */
    async week(number: number) {
      await mustBeMember();
      const week = (await weeks.listOpen()).find(
        (w) => w.number === number && hasOpened(w, now()),
      );
      if (!week) return { week: null };
      const mine = await ticks.listMine([week.id]);
      return { week: { ...week, ticked: tickedFor(mine, week.id) } };
    },
    async startPages() {
      await mustBeMember();
      return (await pages.list())
        .sort((a, b) => a.position - b.position)
        .map(({ slug, title, summary, isDraft, photo }) => ({
          slug,
          title,
          summary,
          isDraft,
          photo: photo ?? null,
        }));
    },
    async startPage(slug: string) {
      await mustBeMember();
      return {
        page: (await pages.list()).find((p) => p.slug === slug) ?? null,
      };
    },
    async tick(weekId: string, thing: WeekThing, done: boolean) {
      await mustBeMember();
      const week = (await weeks.listOpen()).find((w) => w.id === weekId);
      if (!week || !hasOpened(week, now())) throw new Error("WEEK_NOT_OPEN");
      if (done) await ticks.add(weekId, thing);
      else await ticks.remove(weekId, thing);
      return {
        weekId,
        ticked: tickedFor(await ticks.listMine([weekId]), weekId),
      };
    },
  };
}
