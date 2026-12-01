import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarPlus, Users } from "lucide-react";
import { api } from "../../lib/client";
import { PageHeading } from "../../ui/primitives";
import { LoadProblem } from "../weeks/problems";
import { useAccess } from "../members/Access";
import { brand } from "../../brand";
import { openingTime } from "./dates";
import { later } from "../weeks/later";
/** The page anyone who is not the founder sees at the founder's area: nothing from it. */
export function NotForMembers() {
  return (
    <>
      <PageHeading
        eyebrow={brand.founderArea.toUpperCase()}
        title={brand.founderArea + " is not for members."}
      >
        It is where {brand.founderName} adds and schedules the weeks. Your week
        is on This week.
      </PageHeading>
      <Link className="primary" to="/this-week">
        Back to This week <ArrowRight size={17} />
      </Link>
    </>
  );
}
/** Shows its page to the founder only. */
export function FounderOnly({ children }: { children: ReactNode }) {
  const access = useAccess();
  if (access.isPending)
    return (
      <div role="status" aria-live="polite">
        <PageHeading eyebrow="CHILLI COMMUNITY" title="Opening Chilli…">
          Checking who is signed in.
        </PageHeading>
      </div>
    );
  if (access.isError)
    return (
      <LoadProblem
        note=""
        error={access.error}
        what={brand.founderArea}
        retry={() => void access.refetch()}
      />
    );
  return access.data.founder ? <>{children}</> : <NotForMembers />;
}
function statusWords(week: { status: string; opensAt: string }) {
  if (week.status === "scheduled")
    return "Scheduled: opens " + openingTime(week.opensAt);
  if (week.status === "this-week") return "This week";
  return later.pastWeeks
    ? "Open, in Past weeks"
    : "Earlier week: members see This week only";
}
export function FounderArea() {
  const weeks = useQuery({
    queryKey: ["founderWeeks"],
    queryFn: () => api.founderWeeks.query(),
  });
  return (
    <>
      <PageHeading eyebrow="ONLY YOU CAN SEE THIS" title={brand.founderArea}>
        Only you can see this. Members never can.
      </PageHeading>
      <div className="area-actions">
        <Link className="primary" to="/founder-area/add-week">
          <CalendarPlus size={18} aria-hidden="true" /> Add next week
        </Link>
        <Link className="secondary" to="/founder-area/members">
          <Users size={18} aria-hidden="true" /> Members
        </Link>
      </div>
      <div className="pilot-panels">
        <section id="pilot-invitations" className="panel">
          <h2>Who is invited first</h2>
          <p>
            Six invited, four joined at £8 a month: Nadia, Megan, Jo and Tom.
          </p>
          <p>Nadia, Megan, Jo, Tom, Dee, Ali</p>
        </section>
        <section id="pilot-reminder" className="panel">
          <h2>Tuesday reminder</h2>
          <p>
            From Tuesday 27 October, Priya texts every member herself on Tuesday
            morning.
          </p>
        </section>
        <section id="pilot-feedback" className="panel">
          <h2>Feedback log</h2>
          <p>Jo</p>
          <blockquote>
            “Done. Can you give me a nudge on Tuesdays? I’m at work till nine on
            Mondays and I’ll forget.”
          </blockquote>
        </section>
      </div>
      <section aria-labelledby="weeks-title" className="area-section">
        <h2 id="weeks-title">Every week</h2>
        {weeks.isPending ? (
          <p role="status">Opening the weeks…</p>
        ) : weeks.isError ? (
          <LoadProblem
            note=""
            error={weeks.error}
            what="the weeks"
            retry={() => void weeks.refetch()}
          />
        ) : weeks.data.length ? (
          <ul className="area-weeks">
            {weeks.data.map((week) => (
              <li key={week.id} className={"area-week " + week.status}>
                <span className="thing-kind">{week.title}</span>
                <span className="area-week-title">{week.recipeTitle}</span>
                <span className="area-week-status">{statusWords(week)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel">No weeks yet. Add the first one.</p>
        )}
      </section>
    </>
  );
}
