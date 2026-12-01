import { Layers, Sparkles } from "lucide-react";
import { PageHeading } from "../../ui/primitives";
import { brand } from "../../brand";
import { config, founderName } from "../../lib/client";
import { later } from "../weeks/later";
/** How Chilli works, for members: the week and the challenge, in their words. */
export function Guide() {
  return (
    <>
      <PageHeading eyebrow="GETTING STARTED" title="How Chilli works.">
        {brand.signInDescription}
      </PageHeading>
      <figure className="guide-hero">
        <img
          src="/photos/windowsill-row.jpg"
          alt="A bright kitchen windowsill with a row of chilli plants in different pots, some with red chillies, a kettle and a mug behind."
          width={1200}
          height={900}
        />
      </figure>
      <section className="panel guide-intro">
        <span className="card-icon mint">
          <Layers size={24} />
        </span>
        <div>
          <h2>Each week, three things</h2>
          <p>
            {founderName} opens a new week with a recipe to cook, a short video
            to watch and a challenge post with a small job for your plant.
            {later.pastWeeks
              ? " The new week opens on its own, and last week moves to Past weeks."
              : " The new week opens on its own and takes the place of last week."}
          </p>
        </div>
      </section>
      <div className="guide-steps">
        {[
          [
            "01",
            "Open This week",
            "Read the recipe, watch the video (with captions if you like) and do the week’s job. Tick each one off as you go. Your ticks are only yours.",
            "chopping|Chilli and garlic being chopped on a wooden board, a knife beside them.",
          ],
          [
            "02",
            "Show your windowsill",
            "Post a photo with a few words to the week’s posts. Other members can give it a chilli. Only signed-in members see it, and you can remove your own post at any time.",
            "repotting|Two pairs of hands repotting a small chilli plant into a terracotta pot, compost spilled on newspaper.",
          ],
          ...(later.pastWeeks
            ? [
                [
                  "03",
                  "Catch up any time",
                  "Every earlier week stays in Past weeks, with your own ticks." +
                    (later.startPages
                      ? " The windowsill starter list and the rescue card are on Home from the start."
                      : ""),
                  "notebook|An open notebook with pencil notes and a small sketch of a plant, beside a mug on a kitchen table.",
                ],
              ]
            : []),
        ].map(([n, title, body, pic]) => {
          const [file, alt] = (pic ?? "|").split("|");
          return (
            <section className="guide-step" key={n}>
              <img
                src={"/photos/" + file + ".jpg"}
                alt={alt}
                loading="lazy"
                width={600}
                height={450}
              />
              <div>
                <span>{n}</span>
                <h2>{title}</h2>
                <p>{body}</p>
              </div>
            </section>
          );
        })}
      </div>
      <section className="quiet-banner">
        <Sparkles size={27} />
        <div>
          <h3>Start where you are.</h3>
          <p>
            A windowsill, a pot and what is already in your kitchen is enough to
            begin.
          </p>
        </div>
      </section>
      <section className="panel support-panel">
        <h2>Something not working?</h2>
        <p>
          {config.demo
            ? "This is a read-only course demo. You can look round, but ticks, posts, names and uploads are not saved."
            : "If something does not save, the app says so and gives you a Try again button."}
        </p>
        <p>
          If it still doesn’t work, tell {founderName} what you tried and what
          happened, with a screenshot if you can. Leave passwords and anything
          private out of it.
        </p>
      </section>
    </>
  );
}
