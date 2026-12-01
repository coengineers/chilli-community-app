import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { api } from "../../lib/client";
import { Dots } from "../weeks/PastWeeks";
import { useThisWeek } from "../weeks/ThisWeek";
import {
  Initial,
  PostPhoto,
  chilliCount,
  postedWhen,
  useWeekPosts,
} from "../challenge/WeekPosts";

/** A strip of the weeks so far, newest first, each with its picture and how much of it you did. */
export function WeeksSoFar() {
  const query = useQuery({
    queryKey: ["pastWeeks"],
    queryFn: () => api.pastWeeks.query(),
  });
  if (!query.data?.length) return null;
  return (
    <section aria-labelledby="so-far-title" className="home-section">
      <div className="section-heading">
        <h2 id="so-far-title">Your weeks so far</h2>
        <Link to="/past-weeks" className="section-link">
          All past weeks <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <ul className="week-strip">
        {query.data.map((week) => (
          <li key={week.number}>
            <Link
              to="/weeks/$number"
              params={{ number: String(week.number) }}
              className="strip-card"
            >
              <img
                src={week.photo.src}
                alt={week.photo.alt}
                loading="lazy"
                width={600}
                height={450}
              />
              <span className="strip-text">
                <span className="thing-kind">{week.title}</span>
                <span className="strip-title">{week.recipeTitle}</span>
                <span className="past-week-done">
                  <Dots done={week.done} />
                  {week.done} of 3 done
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The latest posts from this week, as small photo cards that open This week. */
export function FromTheMembers() {
  const week = useThisWeek().data?.week;
  if (!week) return null;
  return <Feed weekId={week.id} />;
}
function Feed({ weekId }: { weekId: string }) {
  const query = useWeekPosts(weekId);
  const posts = query.data?.member ? query.data.posts.slice(0, 3) : [];
  if (!posts.length) return null;
  return (
    <section aria-labelledby="members-title" className="home-section">
      <div className="section-heading">
        <h2 id="members-title">From the members this week</h2>
        <Link to="/this-week" className="section-link">
          See every post <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <ul className="feed-strip">
        {posts.map((post) => (
          <li key={post.id} className="feed-tile">
            <PostPhoto post={post} />
            <div className="feed-tile-body">
              <p className="post-head">
                <Initial name={post.author} />
                <span className="post-who">
                  <strong>{post.author}</strong>
                  <span>{postedWhen(post.createdAt)}</span>
                </span>
              </p>
              <p className="feed-caption">{post.caption}</p>
              <p className="feed-meta">
                {chilliCount(post.chillies)}
                {post.replies.length
                  ? " · " +
                    post.replies.length +
                    (post.replies.length === 1 ? " reply" : " replies")
                  : ""}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
