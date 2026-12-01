import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { api } from "../../lib/client";
import { PageHeading } from "../../ui/primitives";
import { WeekLabels, WeekView } from "./WeekView";
import { WeekHero } from "./WeekHero";
import { WeekJump } from "./WeekJump";
import { LoadProblem } from "./problems";
/** Three small marks, one filled for each thing done. */
export function Dots({ done }: { done: number }) {
  return (
    <span className="dots" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < done ? "on" : ""} />
      ))}
    </span>
  );
}
function PastProgress({
  weeks,
}: {
  weeks: { done: number; number: number }[];
}) {
  const done = weeks.reduce((sum, w) => sum + w.done, 0);
  const all = weeks.length * 3;
  return (
    <div className="past-summary">
      <strong>
        {done} of {all} done across {weeks.length} past weeks
      </strong>
      <span className="progress-track" aria-hidden="true">
        <span style={{ width: (done / all) * 100 + "%" }} />
      </span>
    </div>
  );
}
export function PastWeeks() {
  const query = useQuery({
    queryKey: ["pastWeeks"],
    queryFn: () => api.pastWeeks.query(),
  });
  return (
    <>
      <PageHeading eyebrow="PAST WEEKS" title="Every week stays here.">
        Catch up on any earlier recipe, video and post, and tick them off when
        you do.
      </PageHeading>
      {query.isPending ? (
        <p role="status">Opening past weeks…</p>
      ) : query.isError ? (
        <LoadProblem
          error={query.error}
          what="past weeks"
          retry={() => void query.refetch()}
        />
      ) : query.data?.length ? (
        <>
          <PastProgress weeks={query.data} />
          <ul className="past-weeks">
            {query.data.map((week) => (
              <li key={week.number}>
                <Link
                  to="/weeks/$number"
                  params={{ number: String(week.number) }}
                  className="past-week"
                >
                  <img
                    className="past-week-photo"
                    src={week.photo.src}
                    alt={week.photo.alt}
                    loading="lazy"
                    width={600}
                    height={450}
                  />
                  <span className="past-week-text">
                    <span className="thing-kind">{week.title}</span>
                    <span className="past-week-title">{week.recipeTitle}</span>
                    <span className="past-week-done">
                      <Dots done={week.done} />
                      {week.done} of 3 done
                      {week.isTest ? " · Test" : ""}
                    </span>
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <section className="panel week-empty">
          <h2>Past weeks will build up here.</h2>
          <p>Week one is this week.</p>
        </section>
      )}
    </>
  );
}
export function PastWeek() {
  const { number } = useParams({ from: "/weeks/$number" });
  const valid = /^\d{1,6}$/.test(number);
  const query = useQuery({
    queryKey: ["week", Number(number)],
    queryFn: () => api.week.query({ number: Number(number) }),
    enabled: valid,
  });
  const week = query.data?.week;
  return (
    <>
      <Link to="/past-weeks" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> Past weeks
      </Link>
      {valid && query.isPending ? (
        <p role="status">Opening that week…</p>
      ) : query.isError ? (
        <LoadProblem
          error={query.error}
          what="this week"
          retry={() => void query.refetch()}
        />
      ) : !week ? (
        <PageHeading eyebrow="PAST WEEKS" title="That week isn’t here.">
          It may not have opened yet. Every week that has opened is in Past
          weeks.
        </PageHeading>
      ) : (
        <>
          <WeekLabels week={week} />
          <WeekHero
            week={week}
            level={1}
            eyebrow={"Catch up · " + week.title}
            suffix="that week"
            action={<WeekJump />}
          />
          <WeekView week={week} />
        </>
      )}
    </>
  );
}
