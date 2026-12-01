import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { api } from "../../lib/client";
import { PageHeading } from "../../ui/primitives";
import { WeekLabels, WeekView } from "./WeekView";
import { LoadProblem } from "./problems";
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
        <ul className="past-weeks">
          {query.data.map((week) => (
            <li key={week.number}>
              <Link
                to="/weeks/$number"
                params={{ number: String(week.number) }}
                className="past-week"
              >
                <span className="thing-kind">{week.title}</span>
                <span className="past-week-title">{week.recipeTitle}</span>
                <span className="past-week-done">
                  {week.done} of 3 done
                  {week.isTest ? " · Test" : ""}
                </span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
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
          <PageHeading eyebrow="CATCH UP" title={week.title}>
            Your ticks from that week are here, and you can tick them off now.
          </PageHeading>
          <WeekLabels week={week} />
          <WeekView week={week} />
        </>
      )}
    </>
  );
}
