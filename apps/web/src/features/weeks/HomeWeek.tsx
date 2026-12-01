import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { LoadProblem } from "./problems";
import { useThisWeek } from "./ThisWeek";
import { WeekLabels } from "./WeekView";
import { WeekHero } from "./WeekHero";
export function HomeWeek() {
  const query = useThisWeek();
  const week = query.data?.week;
  if (query.isPending)
    return (
      <section className="home-week" aria-busy="true">
        <p role="status">Opening this week…</p>
      </section>
    );
  if (query.isError)
    return (
      <section className="home-week" aria-label="This week">
        <LoadProblem
          error={query.error}
          what="this week"
          retry={() => void query.refetch()}
        />
      </section>
    );
  if (!week)
    return (
      <section className="home-week" aria-labelledby="home-week-title">
        <p className="thing-kind">This week</p>
        <h2 id="home-week-title">The first week opens soon.</h2>
        <p>Your recipe, video and job will be here.</p>
      </section>
    );
  return (
    <>
      <WeekLabels week={week} />
      <WeekHero
        week={week}
        eyebrow={"This week · " + week.title}
        action={
          <Link className="primary" to="/this-week">
            Open This week <ArrowRight size={17} />
          </Link>
        }
      />
    </>
  );
}
