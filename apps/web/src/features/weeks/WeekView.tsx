import { captureMode } from "../../lib/capture";
import { Clock, UtensilsCrossed } from "lucide-react";
import { VideoPlayer } from "./VideoPlayer";
import { WeekPosts } from "../challenge/WeekPosts";
import { Progress, TickBox, useWeekTicks } from "./ticks";
import type { Week } from "../../../../../packages/contracts/src";
export function WeekLabels({ week }: { week: Week }) {
  if (captureMode) return null;
  return (
    <span className="week-labels">
      {week.isTest && <span className="chip">Test</span>}
      {week.isDraft && <span className="chip">Draft content</span>}
    </span>
  );
}
export function WeekView({
  week,
  section,
}: {
  week: Week;
  section?: "recipe" | "video" | "post";
}) {
  const { recipe, video, post } = week;
  const ticks = useWeekTicks(week);
  return (
    <div className="week-things">
      <Progress ticked={week.ticked} />
      {!section || section === "recipe" ? (
        <article
          className="week-thing"
          id="the-recipe"
          aria-labelledby="recipe-title"
        >
          <p className="thing-kind">The recipe</p>
          <h2 id="recipe-title">{recipe.title}</h2>
          <p className="thing-intro">{recipe.intro}</p>
          <figure className="recipe-photo">
            <img src={recipe.photo.src} alt={recipe.photo.alt} />
          </figure>
          <dl className="recipe-facts">
            <div>
              <dt>
                <Clock size={16} aria-hidden="true" /> Time
              </dt>
              <dd>{recipe.time}</dd>
            </div>
            <div>
              <dt>
                <UtensilsCrossed size={16} aria-hidden="true" /> Makes
              </dt>
              <dd>{recipe.makes}</dd>
            </div>
          </dl>
          <div className="recipe-body">
            <section aria-labelledby="ingredients-title">
              <h3 id="ingredients-title">You need</h3>
              <ul className="ingredients">
                {recipe.ingredients.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="method-title">
              <h3 id="method-title">Do this</h3>
              <ol className="method">
                {recipe.method.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </section>
          </div>
          {week.number === 1 && recipe.notes.length === 0 && (
            <p className="recipe-note">
              Spoon it over eggs, noodles or a pizza.
            </p>
          )}
          {recipe.notes.map((note) => (
            <p className="recipe-note" key={note.heading}>
              {note.heading && <strong>{note.heading}. </strong>}
              {note.text}
            </p>
          ))}
          <TickBox thing="recipe" week={week} ticks={ticks} />
        </article>
      ) : null}
      {!section || section === "video" ? (
        <article
          className="week-thing"
          id="the-video"
          aria-labelledby="video-title"
        >
          <p className="thing-kind">The video</p>
          <h2 id="video-title">{video.title}</h2>
          <p className="thing-intro">{video.length}.</p>
          <VideoPlayer video={video} />
          <TickBox thing="video" week={week} ticks={ticks} />
        </article>
      ) : null}
      {!section || section === "post" ? (
        <article
          className="week-thing"
          id="the-job"
          aria-labelledby="post-title"
        >
          <p className="thing-kind">This week’s job</p>
          <h2 id="post-title">{post.title}</h2>
          <p className="post-job">{post.job}</p>

          <TickBox thing="post" week={week} ticks={ticks} />
          <WeekPosts weekId={week.id} />
        </article>
      ) : null}
    </div>
  );
}
