import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { api, founderName } from "../../lib/client";
import { PageHeading } from "../../ui/primitives";
import { LoadProblem } from "./problems";
export function YoursFromTheStart() {
  const query = useQuery({
    queryKey: ["startPages"],
    queryFn: () => api.startPages.query(),
  });
  if (!query.data?.length) return null;
  return (
    <section aria-labelledby="yours-title">
      <div className="section-heading">
        <h2 id="yours-title">Yours from the start</h2>
        <span>Two pages to keep coming back to</span>
      </div>
      <ul className="start-pages">
        {query.data.map((page) => (
          <li key={page.slug}>
            <Link
              to="/yours/$slug"
              params={{ slug: page.slug }}
              className="start-page-link"
            >
              {page.photo && (
                <img
                  className="start-page-photo"
                  src={page.photo.src}
                  alt={page.photo.alt}
                  loading="lazy"
                  width={600}
                  height={450}
                />
              )}
              <span className="start-page-text">
                <span className="thing-kind">One page</span>
                <span className="start-page-title">{page.title}</span>
                <span className="start-page-summary">{page.summary}</span>
              </span>
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
export function StartPage() {
  const { slug } = useParams({ from: "/yours/$slug" });
  const valid = /^[a-z][a-z-]{1,40}$/.test(slug);
  const query = useQuery({
    queryKey: ["startPage", slug],
    queryFn: () => api.startPage.query({ slug }),
    enabled: valid,
  });
  const page = query.data?.page;
  return (
    <>
      <Link to="/" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> Home
      </Link>
      {valid && query.isPending ? (
        <p role="status">Opening that page…</p>
      ) : query.isError ? (
        <LoadProblem
          error={query.error}
          what="this page"
          retry={() => void query.refetch()}
        />
      ) : !page ? (
        <PageHeading
          eyebrow="YOURS FROM THE START"
          title="That page isn’t here."
        >
          The windowsill starter list and the rescue card are on Home.
        </PageHeading>
      ) : (
        <>
          <PageHeading eyebrow="YOURS FROM THE START" title={page.title}>
            {page.intro}
          </PageHeading>
          {page.isDraft && (
            <span className="week-labels">
              <span className="chip">Draft: {founderName} writes her own</span>
            </span>
          )}
          <article className="week-thing start-page">
            {page.photo && (
              <figure className="recipe-photo">
                <img src={page.photo.src} alt={page.photo.alt} />
              </figure>
            )}
            {page.sections.map((section) => (
              <section key={section.heading} className="start-page-section">
                <h2>{section.heading}</h2>
                {section.items && (
                  <ul className="ingredients">
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
                {section.text?.map((line) => (
                  <p key={line} className="recipe-note">
                    {line}
                  </p>
                ))}
              </section>
            ))}
          </article>
        </>
      )}
    </>
  );
}
