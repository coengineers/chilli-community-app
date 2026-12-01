import type { ReactNode } from "react";
import { Check, Play, Sprout, UtensilsCrossed } from "lucide-react";
import type { Week, WeekThing } from "../../../../../packages/contracts/src";
import { RecipePhoto } from "./RecipePhoto";
import { Progress } from "./ticks";

const steps: { thing: WeekThing; label: string; icon: typeof Play }[] = [
  { thing: "recipe", label: "Cook it", icon: UtensilsCrossed },
  { thing: "video", label: "Watch it", icon: Play },
  { thing: "post", label: "This week’s job", icon: Sprout },
];

/** The photo-led top of a week: the recipe's photo, the week's name, and how far through it you are. */
export function WeekHero({
  week,
  eyebrow,
  level = 2,
  suffix = "",
  action,
}: {
  week: Week;
  eyebrow: string;
  level?: 1 | 2;
  suffix?: string;
  action?: ReactNode;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <section className="week-hero" aria-labelledby={"hero-" + week.id}>
      <div className="week-hero-photo">
        <RecipePhoto src={week.recipe.photo.src} alt={week.recipe.photo.alt} />
      </div>
      <div className="week-hero-body">
        <p className="kicker">{eyebrow}</p>
        <Heading id={"hero-" + week.id}>{week.recipe.title}</Heading>
        <p className="week-hero-intro">{week.recipe.intro}</p>
        <Progress ticked={week.ticked} suffix={suffix} />
        <ul className="hero-steps" aria-label="This week">
          {steps.map(({ thing, label, icon: Icon }) => {
            const done = week.ticked.includes(thing);
            return (
              <li key={thing} className={done ? "done" : ""}>
                <span className="hero-step-icon" aria-hidden="true">
                  {done ? (
                    <Check size={16} strokeWidth={3} />
                  ) : (
                    <Icon size={16} />
                  )}
                </span>
                <span className="hero-step-label">{label}</span>
                <span className="hero-step-state">
                  {done ? "Done" : "To do"}
                </span>
              </li>
            );
          })}
        </ul>
        {action}
      </div>
    </section>
  );
}
