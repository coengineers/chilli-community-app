import { Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { Progress, thingLabels } from "./ticks";
import { LoadProblem } from "./problems";
import { useThisWeek } from "./ThisWeek";
import { WeekLabels } from "./WeekView";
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
  const things = [
    { thing: "recipe", title: week.recipe.title },
    { thing: "video", title: week.video.title },
    { thing: "post", title: week.post.title },
  ] as const;
  return (
    <section className="home-week" aria-labelledby="home-week-title">
      <p className="thing-kind">This week · {week.title}</p>
      <h2 id="home-week-title">Three things. Do them in any order.</h2>
      <WeekLabels week={week} />
      <ul className="home-things">
        {things.map(({ thing, title }) => {
          const done = week.ticked.includes(thing);
          return (
            <li key={thing} className={done ? "done" : ""}>
              <span className="home-thing-kind">{thingLabels[thing].kind}</span>
              <span className="home-thing-title">{title}</span>
              <span className="home-thing-state">
                {done ? (
                  <Check size={15} strokeWidth={3} aria-hidden="true" />
                ) : null}
                {done ? "Done" : "To do"}
              </span>
            </li>
          );
        })}
      </ul>
      <Progress ticked={week.ticked} />
      <Link className="primary" to="/this-week">
        Open This week <ArrowRight size={17} />
      </Link>
    </section>
  );
}
