import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import type { Week, WeekThing } from "../../../../../packages/contracts/src";
import { api, sessionEnded } from "../../lib/client";
import { SessionEnded } from "./problems";
import { isDemoRefusal, demoRefusalMessage } from "../../lib/refusals";
import { Notice } from "../../ui/primitives";
export const thingLabels: Record<WeekThing, { kind: string; tick: string }> = {
  recipe: { kind: "Recipe", tick: "I made it" },
  video: { kind: "Video", tick: "I’ve watched it" },
  post: { kind: "This week’s job", tick: "Mark job done" },
};
export function Progress({
  ticked,
  suffix = "",
}: {
  ticked: WeekThing[];
  suffix?: string;
}) {
  const done = ticked.length;
  return (
    <div className="week-progress">
      <strong>
        {done} of 3 done{suffix ? " " + suffix : ""}
      </strong>
      <span className="progress-track" aria-hidden="true">
        <span style={{ width: (done / 3) * 100 + "%" }} />
      </span>
    </div>
  );
}
type Pending = Partial<Record<WeekThing, boolean>>;
/**
 * Saves ticks in the order they were made, each shown at once while it saves.
 * A failed save goes back to how it was and offers Try again.
 */
export function useWeekTicks(week: Week) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<Pending>({});
  const [failed, setFailed] = useState<Pending>({});
  const [ended, setEnded] = useState(false);
  const [refused, setRefused] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  function save(thing: WeekThing, done: boolean) {
    setPending((p) => ({ ...p, [thing]: done }));
    setFailed((f) => ({ ...f, [thing]: undefined }));
    queue.current = queue.current.then(async () => {
      try {
        const result = await api.tick.mutate({ weekId: week.id, thing, done });
        const update = (old: unknown) =>
          old && typeof old === "object" && "week" in old && old.week
            ? { ...old, week: { ...(old.week as Week), ticked: result.ticked } }
            : old;
        qc.setQueryData(
          ["thisWeek"],
          (old: { week: Week | null } | undefined) =>
            old?.week?.id === week.id ? update(old) : old,
        );
        qc.setQueryData(["week", week.number], (old: unknown) => update(old));
        void qc.invalidateQueries({ queryKey: ["pastWeeks"] });
      } catch (error) {
        if (isDemoRefusal(error)) setRefused(true);
        else {
          if (sessionEnded(error)) setEnded(true);
          setFailed((f) => ({ ...f, [thing]: done }));
        }
      } finally {
        setPending((p) => ({ ...p, [thing]: undefined }));
      }
    });
    return queue.current;
  }
  return { pending, failed, ended, refused, save };
}
export function TickBox({
  thing,
  week,
  ticks,
}: {
  thing: WeekThing;
  week: Week;
  ticks: ReturnType<typeof useWeekTicks>;
}) {
  const saving = ticks.pending[thing];
  const busy = saving !== undefined;
  // Shown at once while saving; if the save fails it goes back to how it was.
  const checked = busy ? saving : week.ticked.includes(thing);
  const retry = ticks.failed[thing];
  return (
    <div className="tick-row">
      <label className={"tick" + (checked ? " done" : "")}>
        <input
          type="checkbox"
          checked={checked}
          disabled={busy}
          onChange={(event) => void ticks.save(thing, event.target.checked)}
        />
        <span className="tick-box" aria-hidden="true">
          {checked && <Check size={20} strokeWidth={3} />}
        </span>
        <span className="tick-text">{thingLabels[thing].tick}</span>
        <span className="tick-state">
          {busy ? "Saving…" : checked ? "Done" : "To do"}
        </span>
      </label>
      {ticks.refused && !busy && <Notice>{demoRefusalMessage}</Notice>}
      {retry !== undefined && !busy && ticks.ended && <SessionEnded />}
      {retry !== undefined && !busy && !ticks.ended && (
        <Notice error>
          That tick didn’t save. Check your connection and try again.{" "}
          <button
            type="button"
            className="notice-action"
            onClick={() => void ticks.save(thing, retry)}
          >
            Try again
          </button>
        </Notice>
      )}
    </div>
  );
}
