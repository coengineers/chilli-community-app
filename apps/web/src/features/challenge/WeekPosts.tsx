import { captureMode } from "../../lib/capture";
import { useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import {
  api,
  auth,
  noteDemoRefusal,
  sessionEnded,
  shownDate,
  signInAgain,
} from "../../lib/client";
import { Notice } from "../../ui/primitives";
import { isDemoRefusal, demoRefusalMessage } from "../../lib/refusals";
import {
  challengeMessages,
  maxCaptionLength,
  type ChallengePost,
  type ChallengeReply,
} from "../../../../../packages/contracts/src";
import { preparePhoto, PhotoProblem } from "./photo";
export function useWeekPosts(weekId: string) {
  return useQuery({
    queryKey: ["weekPosts", weekId],
    queryFn: () => api.weekPosts.query({ weekId }),
  });
}
/** "Just now", "5 minutes ago", "3 hours ago", then the date. */
export function postedWhen(createdAt: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(createdAt)) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60)
    return minutes + (minutes === 1 ? " minute" : " minutes") + " ago";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + (hours === 1 ? " hour" : " hours") + " ago";
  return shownDate(createdAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
  });
}
export function chilliCount(count: number): string {
  return count + (count === 1 ? " chilli" : " chillies");
}
async function token() {
  const { data } = await auth.auth.getSession();
  return data.session?.access_token ?? "";
}
function SessionEndedNotice() {
  return (
    <Notice error>
      Your session has ended. Please sign in again.{" "}
      <button
        type="button"
        className="notice-action"
        onClick={() => void signInAgain()}
      >
        Sign in again
      </button>
    </Notice>
  );
}
/** The week's posts, under the week's challenge post. Members only. */
export function WeekPosts({ weekId }: { weekId: string }) {
  const query = useWeekPosts(weekId);
  const [posted, setPosted] = useState(false);
  return (
    <section className="week-posts" aria-labelledby={"posts-" + weekId}>
      <h3 id={"posts-" + weekId}>This week’s post</h3>
      {query.isPending ? (
        <p role="status">Opening…</p>
      ) : query.isError ? (
        sessionEnded(query.error) ? (
          <SessionEndedNotice />
        ) : (
          <Notice error>
            We can’t load the week’s posts right now.{" "}
            <button
              type="button"
              className="notice-action"
              onClick={() => void query.refetch()}
            >
              Try again
            </button>
          </Notice>
        )
      ) : !query.data.member ? (
        <p className="posts-members-only">{challengeMessages.notMember}</p>
      ) : (
        <>
          <p className="posts-intro">
            Where everyone shares what they made this week.
          </p>
          <PostForm
            weekId={weekId}
            onPosted={() => setPosted(true)}
            onOpen={() => setPosted(false)}
          />
          {posted && !captureMode && (
            <Notice>Posted to this week’s challenge.</Notice>
          )}
          {query.data.posts.length === 0 ? (
            <p className="posts-empty">
              No posts yet this week. Be the first: post your photo.
            </p>
          ) : (
            <ul className="post-list">
              {query.data.posts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
type Sending = "idle" | "preparing" | "sending";
function PostForm({
  weekId,
  onPosted,
  onOpen,
}: {
  weekId: string;
  onPosted: () => void;
  onOpen: () => void;
}) {
  const qc = useQueryClient();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [caption, setCaption] = useState("");
  const [problem, setProblem] = useState("");
  const [ended, setEnded] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const [sending, setSending] = useState<Sending>("idle");
  // One id for this post, kept for every try, so the same post is never kept twice.
  const postId = useRef(crypto.randomUUID());
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!photo) return setPreview("");
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open]);
  function reset() {
    setOpen(false);
    setPhoto(null);
    setCaption("");
    setProblem("");
    setEnded(false);
    setCanRetry(false);
    postId.current = crypto.randomUUID();
  }
  async function choose(file: File) {
    setProblem("");
    setCanRetry(false);
    setSending("preparing");
    try {
      setPhoto(await preparePhoto(file));
    } catch (error) {
      setPhoto(null);
      setProblem(
        error instanceof PhotoProblem && error.kind === "too-big"
          ? challengeMessages.tooBig
          : challengeMessages.notPhoto,
      );
    } finally {
      setSending("idle");
    }
  }
  async function send() {
    // Post stays focusable while busy, so a keyboard user keeps their place.
    if (sending !== "idle") return;
    if (!photo) return setProblem("Choose a photo first.");
    setProblem("");
    setEnded(false);
    setCanRetry(false);
    setSending("sending");
    const body = new FormData();
    body.set("id", postId.current);
    body.set("weekId", weekId);
    body.set("caption", caption);
    body.set("photo", new File([photo], "photo.jpg", { type: "image/jpeg" }));
    try {
      const response = noteDemoRefusal(
        await fetch("/api/challenge/posts", {
          method: "POST",
          body,
          headers: { Authorization: "Bearer " + (await token()) },
        }),
      );
      if (response.status === 401) return setEnded(true);
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (response.status >= 500 || !payload?.error) throw new Error();
        return setProblem(payload.error);
      }
      await qc.invalidateQueries({ queryKey: ["weekPosts", weekId] });
      reset();
      onPosted();
    } catch {
      setProblem("Your post didn’t send. Check your connection and try again.");
      setCanRetry(true);
    } finally {
      setSending("idle");
    }
  }
  if (!open)
    return (
      <button
        type="button"
        className="primary post-open"
        onClick={() => {
          onOpen();
          setOpen(true);
        }}
      >
        <Camera size={18} aria-hidden="true" />
        Post my windowsill photo
      </button>
    );
  const busy = sending !== "idle";
  return (
    <form
      className="post-form"
      aria-labelledby={ids + "-title"}
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <h4 id={ids + "-title"} tabIndex={-1} ref={heading}>
        Post your windowsill
      </h4>
      <label className={"photo-pick" + (preview ? " chosen" : "")}>
        {preview ? (
          <img src={preview} alt="Your chosen photo" />
        ) : (
          <span className="photo-pick-empty">
            <ImagePlus size={28} aria-hidden="true" />
          </span>
        )}
        <span className="photo-pick-label">
          {sending === "preparing"
            ? "Getting your photo ready…"
            : preview
              ? "Choose another photo"
              : "Choose a photo"}
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void choose(file);
            event.target.value = "";
          }}
        />
      </label>
      <label htmlFor={ids + "-caption"}>What does the light do?</label>
      <textarea
        id={ids + "-caption"}
        placeholder="Morning sun until about ten, then shade."
        value={caption}
        maxLength={maxCaptionLength}
        rows={3}
        onChange={(event) => setCaption(event.target.value)}
      />
      {ended && <SessionEndedNotice />}
      {problem && (
        <Notice error>
          {problem}
          {canRetry && (
            <>
              {" "}
              <button
                type="button"
                className="notice-action"
                onClick={() => void send()}
              >
                Try again
              </button>
            </>
          )}
        </Notice>
      )}
      <div className="post-form-actions">
        <button type="submit" className="primary" aria-disabled={busy}>
          {sending === "sending" ? "Posting…" : "Post"}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={sending === "sending"}
          onClick={reset}
        >
          Cancel
        </button>
      </div>
      <p className="field-hint">Only Chilli members see your photo.</p>
    </form>
  );
}
/** A post's photo, fetched with the member's own sign-in: there is no public link to it. */
export function PostPhoto({ post }: { post: ChallengePost }) {
  const photo = useQuery({
    queryKey: ["challengePhoto", post.id],
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const response = await fetch("/api/challenge/photos/" + post.id, {
        headers: { Authorization: "Bearer " + (await token()) },
      });
      if (!response.ok) throw new Error("PHOTO_UNAVAILABLE");
      return response.blob();
    },
  });
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!photo.data) return;
    const next = URL.createObjectURL(photo.data);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [photo.data]);
  const alt =
    "Photo by " + post.author + (post.caption ? ": " + post.caption : "");
  if (photo.isError)
    return (
      <div className="post-photo missing">
        <p>This photo didn’t load.</p>
        <button
          type="button"
          className="secondary"
          onClick={() => void photo.refetch()}
        >
          Try again
        </button>
      </div>
    );
  if (!url)
    return (
      <div className="post-photo loading" role="status">
        Loading the photo…
      </div>
    );
  return <img className="post-photo" src={url} alt={alt} />;
}
/** A round badge with the person's first letter. Decorative: the name is always beside it. */
export function Initial({ name }: { name: string }) {
  return (
    <span className="initial" aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
export function PostCard({ post }: { post: ChallengePost }) {
  return (
    <li className="post-card" aria-label={"Post by " + post.author}>
      <div className="post-head">
        <Initial name={post.author} />
        <span className="post-who">
          <strong>{post.author}</strong>
          <span>{postedWhen(post.createdAt)}</span>
        </span>
      </div>
      <PostPhoto post={post} />
      {post.caption && <p className="post-caption">{post.caption}</p>}
      <div className="post-foot">
        {post.mine ? (
          <RemoveOwnPost post={post} />
        ) : (
          <ChilliButton post={post} />
        )}
      </div>
      {post.replies.length > 0 && <Replies replies={post.replies} />}
    </li>
  );
}
function Replies({ replies }: { replies: ChallengeReply[] }) {
  return (
    <ul
      className="reply-list"
      aria-label={
        replies.length === 1 ? "1 reply" : replies.length + " replies"
      }
    >
      {replies.map((reply) => (
        <li
          key={reply.id}
          className={reply.isFounder ? "reply founder" : "reply"}
        >
          <Initial name={reply.author} />
          <div>
            <p className="reply-head">
              <strong>{reply.author}</strong>
              {reply.isFounder && <span className="founder-tag">Founder</span>}
              <span>{postedWhen(reply.createdAt)}</span>
            </p>
            <p className="reply-body">{reply.body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
/** The chilli, drawn from Chilli's own pod mark. */
function ChilliIcon() {
  return (
    <svg className="chilli-icon" viewBox="18 8 58 76" aria-hidden="true">
      <path d="M58 27c-3-5-3-10 1-15" className="chilli-stalk" />
      <path
        d="M45 30c6-5 20-5 25 3c4 7 1 17-5 26c-8 12-21 20-36 22c-5 1-7-3-3-5c12-6 19-15 20-28c0-8-3-13-1-18z"
        className="chilli-pod"
      />
    </svg>
  );
}
/**
 * One chilli per member per post. It shows at once while it saves; if the save
 * fails it goes back to how it was, with Try again.
 */
function ChilliButton({ post }: { post: ChallengePost }) {
  const qc = useQueryClient();
  const [saving, setSaving] = useState<boolean | null>(null);
  const [failed, setFailed] = useState<boolean | null>(null);
  const [ended, setEnded] = useState(false);
  const [refused, setRefused] = useState(false);
  const given = saving ?? post.gaveChilli;
  const count =
    saving === null
      ? post.chillies
      : post.chillies + (saving === post.gaveChilli ? 0 : saving ? 1 : -1);
  async function save(give: boolean) {
    setSaving(give);
    setFailed(null);
    setEnded(false);
    setRefused(false);
    try {
      const result = await api.chilli.mutate({ postId: post.id, give });
      qc.setQueriesData<{ member: boolean; posts: ChallengePost[] }>(
        { queryKey: ["weekPosts"] },
        (old) =>
          old && {
            ...old,
            posts: old.posts.map((p) =>
              p.id === post.id
                ? {
                    ...p,
                    chillies: result.chillies,
                    gaveChilli: result.gaveChilli,
                  }
                : p,
            ),
          },
      );
    } catch (error) {
      if (isDemoRefusal(error)) setRefused(true);
      else if (sessionEnded(error)) setEnded(true);
      else setFailed(give);
    } finally {
      setSaving(null);
    }
  }
  return (
    <>
      <div className="chilli-row">
        <button
          type="button"
          className={"chilli-button" + (given ? " given" : "")}
          aria-pressed={given}
          // Not disabled while saving, so keyboard focus stays on the chilli.
          aria-disabled={saving !== null}
          onClick={() => {
            if (saving === null) void save(!given);
          }}
        >
          <ChilliIcon />
          Chilli
        </button>
        <p className="post-chillies" aria-live="polite">
          {chilliCount(count)}
          {saving !== null ? " · Saving…" : given ? " · You gave a chilli" : ""}
        </p>
      </div>
      {ended && <SessionEndedNotice />}
      {refused && <Notice>{demoRefusalMessage}</Notice>}
      {failed !== null && (
        <Notice error>
          That chilli didn’t save. Try again.{" "}
          <button
            type="button"
            className="notice-action"
            onClick={() => void save(failed)}
          >
            Try again
          </button>
        </Notice>
      )}
    </>
  );
}
/** A member's own post: its chilli count, and Remove with a confirm step first. */
function RemoveOwnPost({ post }: { post: ChallengePost }) {
  const qc = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ended, setEnded] = useState(false);
  const [refused, setRefused] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (asking && element) {
      element.showModal();
      element.querySelector<HTMLButtonElement>("button")?.focus();
      return () => element.close();
    }
  }, [asking]);
  function close() {
    setAsking(false);
    opener.current?.focus();
  }
  async function remove() {
    setBusy(true);
    setFailed(false);
    setEnded(false);
    setRefused(false);
    try {
      await api.removePost.mutate({ postId: post.id });
      setAsking(false);
      await qc.invalidateQueries({ queryKey: ["weekPosts"] });
    } catch (error) {
      setAsking(false);
      if (isDemoRefusal(error)) setRefused(true);
      else if (sessionEnded(error)) setEnded(true);
      else setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="chilli-row">
        <p className="post-chillies">
          {chilliCount(post.chillies)} · Your post
        </p>
        <button
          ref={opener}
          type="button"
          className="secondary remove-post"
          onClick={() => setAsking(true)}
        >
          <Trash2 size={17} aria-hidden="true" />
          Remove
        </button>
      </div>
      {ended && <SessionEndedNotice />}
      {refused && <Notice>{demoRefusalMessage}</Notice>}
      {failed && (
        <Notice error>
          Your post wasn’t removed. Try again.{" "}
          <button
            type="button"
            className="notice-action"
            onClick={() => void remove()}
          >
            Try again
          </button>
        </Notice>
      )}
      {asking && (
        <dialog
          ref={dialog}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="modal"
          onCancel={close}
          onKeyDown={(event) => {
            if (event.key !== "Tab") return;
            const buttons =
              event.currentTarget.querySelectorAll<HTMLButtonElement>(
                "button:not(:disabled)",
              );
            const first = buttons[0];
            const last = buttons[buttons.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }}
        >
          <h2 id={titleId}>Remove your post?</h2>
          <p>
            Your photo and words go for everyone, with its chillies. This cannot
            be undone.
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={close}>
              Keep post
            </button>
            <button
              disabled={busy}
              className="danger"
              onClick={() => void remove()}
            >
              {busy ? "Removing…" : "Remove post"}
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
