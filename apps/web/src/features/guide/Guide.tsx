import { Layers, Sparkles } from "lucide-react";
import { PageHeading } from "../../ui/primitives";
export function Guide() {
  return (
    <>
      <PageHeading
        eyebrow="GETTING STARTED"
        title="Start small. Make it yours."
      >
        You don’t need to understand the code to understand your starting point.
      </PageHeading>
      <section className="panel guide-intro">
        <span className="card-icon mint">
          <Layers size={24} />
        </span>
        <div>
          <h2>A foundation for your business app</h2>
          <p>
            This is the starting structure you’ll build on with Claude during
            Ship. It gives you a working account, a private place for files and
            space for your first useful customer experience.
          </p>
        </div>
      </section>
      <div className="guide-steps">
        {[
          [
            "01",
            "Try the essentials",
            "Add your name in My account. Upload a practice file, download it, then sign out and back in. Your saved work should still be here.",
          ],
          [
            "02",
            "Decide who you’re helping",
            "Bring your reviewed product brief into Ship. Describe the person, the problem and the one useful thing they should be able to do.",
          ],
          [
            "03",
            "Build one useful journey with Claude",
            "Ask Claude to plan a small change, explain which parts it touches and show you how to check it. Review the working result before sharing it.",
          ],
        ].map(([n, title, body]) => (
          <section className="guide-step" key={n}>
            <span>{n}</span>
            <div>
              <h2>{title}</h2>
              <p>{body}</p>
            </div>
          </section>
        ))}
      </div>
      <section className="quiet-banner">
        <Sparkles size={27} />
        <div>
          <h3>The same starting point. Different businesses.</h3>
          <p>
            A chilli community and your own business can begin here. Recipes,
            communities, payments and other product features come later, when
            your product brief calls for them.
          </p>
        </div>
      </section>
      <section className="panel support-panel">
        <h2>Something not working?</h2>
        <p>
          Try the action again. If it still fails, tell Claude what you
          expected, what happened and any error shown. Keep passwords and
          private information out of screenshots.
        </p>
        <p>
          If you’re still stuck, use your private course support route with the founder
          or a course guide.
        </p>
      </section>
    </>
  );
}
