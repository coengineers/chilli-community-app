import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/client";
import { WeekLabels, WeekView } from "./WeekView";
import { LoadProblem } from "./problems";
import { WeekHero } from "./WeekHero";
import { WeekJump } from "./WeekJump";
export function useThisWeek() {
  return useQuery({
    queryKey: ["thisWeek"],
    queryFn: () => api.thisWeek.query(),
  });
}
const sections = {
  recipe: ["Recipes", "A new recipe every week."],
  video: ["Videos", "A short video every week."],
  post: ["Community", "Where everyone shares what they made this week."],
} as const;
export function ThisWeek({
  section,
}: { section?: keyof typeof sections } = {}) {
  const query = useThisWeek();
  const week = query.data?.week;
  return (
    <>
      {query.isPending ? (
        <p role="status">Opening this week…</p>
      ) : query.isError ? (
        <LoadProblem
          error={query.error}
          what="this week"
          retry={() => void query.refetch()}
        />
      ) : !week ? (
        <section className="panel week-empty">
          <h1>The first week opens soon.</h1>
          <p>Your recipe, video and job will be here.</p>
        </section>
      ) : (
        <>
          <WeekLabels week={week} />
          {section && (
            <header className="page-heading">
              <h1>{sections[section][0]}</h1>
              <p>{sections[section][1]}</p>
            </header>
          )}
          {!section && (
            <WeekHero
              week={week}
              level={1}
              eyebrow={"This week · " + week.title}
              action={<WeekJump />}
            />
          )}
          <WeekView week={week} section={section} />
        </>
      )}
    </>
  );
}
