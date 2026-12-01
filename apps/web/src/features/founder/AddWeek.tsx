import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CalendarCheck, FileText, ImagePlus } from "lucide-react";
import { auth, signInAgain } from "../../lib/client";
import { Notice, PageHeading } from "../../ui/primitives";
import { preparePhoto, PhotoProblem } from "../challenge/photo";
import { weekMessages } from "../../../../../packages/contracts/src";
import { brand } from "../../brand";
import { later } from "../weeks/later";
const empty = {
  recipe: {
    title: "",
    intro: "",
    photoAlt: "",
    time: "",
    makes: "",
    ingredients: "",
    method: "",
  },
  video: { title: "", length: "", address: "" },
  post: { title: "", job: "", from: brand.founderName + ", " + brand.name },
  opensAt: "",
};
type Draft = typeof empty;
/** One labelled field. Hints are tied to the field for screen readers. */
function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="week-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && (
        <p className="field-hint" id={id + "-hint"}>
          {hint}
        </p>
      )}
    </div>
  );
}
export function AddWeek() {
  const ids = useId();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(empty);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [captions, setCaptions] = useState<{
    name: string;
    text: string;
  } | null>(null);
  const [problem, setProblem] = useState("");
  const [canRetry, setCanRetry] = useState(false);
  const [ended, setEnded] = useState(false);
  const [busy, setBusy] = useState<"idle" | "photo" | "saving">("idle");
  // One id for this week, kept for every try, so the same week is never saved twice.
  const weekId = useRef(crypto.randomUUID());
  const problemRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!photo) return setPreview("");
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  useEffect(() => {
    if (problem) problemRef.current?.focus();
  }, [problem]);
  function set<K extends "recipe" | "video" | "post">(
    part: K,
    field: keyof Draft[K],
    value: string,
  ) {
    setDraft((d) => ({ ...d, [part]: { ...d[part], [field]: value } }));
  }
  async function choosePhoto(file: File) {
    setProblem("");
    setBusy("photo");
    try {
      setPhoto(await preparePhoto(file));
    } catch (error) {
      setPhoto(null);
      setProblem(
        error instanceof PhotoProblem && error.kind === "too-big"
          ? weekMessages.tooBig
          : weekMessages.notPhoto,
      );
    } finally {
      setBusy("idle");
    }
  }
  async function chooseCaptions(file: File) {
    setProblem("");
    if (file.size > 50_000 || file.type.startsWith("image/")) {
      setCaptions(null);
      return setProblem(weekMessages.notCaptions);
    }
    setCaptions({ name: file.name, text: await file.text() });
  }
  async function save() {
    if (busy !== "idle") return;
    setProblem("");
    setCanRetry(false);
    setEnded(false);
    setBusy("saving");
    const opens = draft.opensAt ? new Date(draft.opensAt) : null;
    const body = new FormData();
    body.set("id", weekId.current);
    body.set(
      "week",
      JSON.stringify({
        ...draft,
        video: { ...draft.video, captions: captions?.text ?? "" },
        opensAt:
          opens && Number.isFinite(opens.getTime()) ? opens.toISOString() : "",
      }),
    );
    if (photo)
      body.set(
        "photo",
        new File([photo], "recipe.jpg", { type: "image/jpeg" }),
      );
    try {
      const { data } = await auth.auth.getSession();
      const response = await fetch("/api/weeks", {
        method: "POST",
        body,
        headers: {
          Authorization: "Bearer " + (data.session?.access_token ?? ""),
        },
      });
      if (response.status === 401) return setEnded(true);
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (response.status >= 500 || !payload?.error) throw new Error();
        return setProblem(payload.error);
      }
      await qc.invalidateQueries({ queryKey: ["founderWeeks"] });
      await navigate({ to: "/founder-area" });
    } catch {
      setProblem(weekMessages.notSaved);
      setCanRetry(true);
    } finally {
      setBusy("idle");
    }
  }
  const text = (
    part: "recipe" | "video" | "post",
    field: string,
    label: string,
    hint?: string,
    rows?: number,
  ) => {
    const id = ids + "-" + part + "-" + field;
    const value = (draft[part] as Record<string, string>)[field];
    const onChange = (v: string) => set(part, field as never, v);
    return (
      <Field id={id} label={label} hint={hint}>
        {rows ? (
          <textarea
            id={id}
            rows={rows}
            value={value}
            aria-describedby={hint ? id + "-hint" : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <input
            id={id}
            value={value}
            aria-describedby={hint ? id + "-hint" : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </Field>
    );
  };
  return (
    <>
      <Link to="/founder-area" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> {brand.founderArea}
      </Link>
      <PageHeading eyebrow="ONLY YOU CAN SEE THIS" title="Add next week">
        The recipe, the video and the challenge post, then when it opens.
        {later.pastWeeks
          ? " Members see it from that time, and last week moves into Past weeks."
          : " Members see it on This week from that time, in place of last week."}
      </PageHeading>
      <form
        className="week-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset className="panel">
          <legend>The recipe</legend>
          {text("recipe", "title", "Title")}
          {text(
            "recipe",
            "intro",
            "A short line under the title",
            undefined,
            2,
          )}
          <div className="week-field">
            <span className="field-label" id={ids + "-photo-label"}>
              The photo
            </span>
            <label className={"photo-pick" + (preview ? " chosen" : "")}>
              {preview ? (
                <img src={preview} alt="The recipe photo you chose" />
              ) : (
                <span className="photo-pick-empty">
                  <ImagePlus size={28} aria-hidden="true" />
                </span>
              )}
              <span className="photo-pick-label">
                {busy === "photo"
                  ? "Getting the photo ready…"
                  : preview
                    ? "Choose another photo"
                    : "Choose a photo"}
              </span>
              <input
                type="file"
                aria-labelledby={ids + "-photo-label"}
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                disabled={busy !== "idle"}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void choosePhoto(file);
                  event.target.value = "";
                }}
              />
            </label>
            <p className="field-hint">
              Big photos are made smaller on your phone before they are sent.
            </p>
          </div>
          {text(
            "recipe",
            "photoAlt",
            "What the photo shows",
            "A few words for anyone who cannot see it.",
          )}
          <div className="week-pair">
            {text("recipe", "time", "Time", "For example: 25 minutes")}
            {text("recipe", "makes", "Makes", "For example: 1 small jar")}
          </div>
          {text("recipe", "ingredients", "Ingredients", "One per line.", 6)}
          {text("recipe", "method", "Method", "One step per line.", 8)}
        </fieldset>
        <fieldset className="panel">
          <legend>The video</legend>
          {text("video", "title", "Title")}
          {text("video", "length", "How long it is", "For example: 3 minutes")}
          {text(
            "video",
            "address",
            "The video’s address",
            "Where the video is kept, starting https://",
          )}
          <div className="week-field">
            <span className="field-label" id={ids + "-captions-label"}>
              Captions file
            </span>
            <label className="file-pick">
              <FileText size={20} aria-hidden="true" />
              <span>
                {captions ? captions.name : "Choose the captions file"}
              </span>
              <input
                type="file"
                aria-labelledby={ids + "-captions-label"}
                aria-describedby={ids + "-captions-hint"}
                accept=".vtt,.srt,text/vtt"
                disabled={busy !== "idle"}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void chooseCaptions(file);
                  event.target.value = "";
                }}
              />
            </label>
            <p className="field-hint" id={ids + "-captions-hint"}>
              A .vtt or .srt file from your video editor, so members can read
              along.
            </p>
          </div>
        </fieldset>
        <fieldset className="panel">
          <legend>The challenge post</legend>
          {text("post", "title", "Title", "For example: Show your windowsill")}
          {text("post", "job", "The week’s job", undefined, 4)}
          {text("post", "from", "From")}
        </fieldset>
        <fieldset className="panel">
          <legend>When it opens</legend>
          <Field
            id={ids + "-opens"}
            label="Opens on"
            hint="UK time. Members still see this week until then."
          >
            <input
              id={ids + "-opens"}
              type="datetime-local"
              value={draft.opensAt}
              aria-describedby={ids + "-opens-hint"}
              onChange={(e) =>
                setDraft((d) => ({ ...d, opensAt: e.target.value }))
              }
            />
          </Field>
        </fieldset>
        {ended && (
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
        )}
        {problem && (
          <div tabIndex={-1} ref={problemRef}>
            <Notice error>
              {problem}
              {canRetry && (
                <>
                  {" "}
                  <button
                    type="button"
                    className="notice-action"
                    onClick={() => void save()}
                  >
                    Try again
                  </button>
                </>
              )}
            </Notice>
          </div>
        )}
        <div className="form-footer">
          <button className="primary" aria-disabled={busy !== "idle"}>
            <CalendarCheck size={18} aria-hidden="true" />
            {busy === "saving" ? "Saving…" : "Save and schedule"}
          </button>
        </div>
      </form>
    </>
  );
}
