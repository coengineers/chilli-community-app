import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  Plus,
  BookOpen,
  FileText,
  Download,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import {
  fileOutput,
  maxFileBytes,
  mimeTypes,
} from "../../../../../packages/contracts/src";
import { privateRequest, shownDate } from "../../lib/client";
import { isDemoRefusal, demoRefusalMessage } from "../../lib/refusals";
import { Notice, PageHeading } from "../../ui/primitives";
function ideaTitle(name: string) {
  const bare = name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
  return bare.charAt(0).toUpperCase() + bare.slice(1);
}
function IdeaPicture({ name, type }: { name: string; type: string }) {
  const isImage = /\.(png|jpe?g|webp)$/i.test(name);
  const picture = useQuery({
    queryKey: ["files", "picture", name],
    enabled: isImage,
    staleTime: Infinity,
    queryFn: async () =>
      (await privateRequest("/files/" + encodeURIComponent(name))).blob(),
  });
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!picture.data) return;
    const next = URL.createObjectURL(picture.data);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [picture.data]);
  if (isImage && url)
    return <img src={url} alt={ideaTitle(name)} loading="lazy" />;
  return (
    <div className="idea-picture-empty" role={isImage ? "status" : undefined}>
      <FileText size={30} />
      <span>{isImage ? "Loading the photo…" : type}</span>
    </div>
  );
}
export function Files() {
  const qc = useQueryClient();
  const files = useQuery({
    queryKey: ["files"],
    queryFn: async () =>
      z.array(fileOutput).parse(await (await privateRequest("/files")).json()),
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removeName, setRemoveName] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (removeName && element) {
      element.showModal();
      element.querySelector("button")?.focus();
      return () => element.close();
    }
  }, [removeName]);
  async function upload(file: File) {
    setError("");
    setMessage("");
    if (file.size > maxFileBytes || !mimeTypes.includes(file.type)) {
      setError(
        "Choose a photo, a screenshot, a PDF or a text note under 2 MB.",
      );
      return;
    }
    setBusy(true);
    try {
      await privateRequest("/files/" + encodeURIComponent(file.name), {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });
      await qc.invalidateQueries({ queryKey: ["files"] });
      setMessage("Saved to your recipe ideas.");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Upload failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function download(name: string) {
    try {
      const blob = await (
        await privateRequest("/files/" + encodeURIComponent(name))
      ).blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("We could not download that recipe idea. Try again.");
    }
  }
  async function remove(name: string) {
    setBusy(true);
    try {
      await privateRequest("/files/" + encodeURIComponent(name), {
        method: "DELETE",
      });
      setRemoveName(null);
      await qc.invalidateQueries({ queryKey: ["files"] });
      setMessage("That recipe idea was removed. This cannot be undone.");
    } catch (error) {
      setRemoveName(null);
      setError(
        isDemoRefusal(error)
          ? demoRefusalMessage
          : "We could not remove that recipe idea. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="MY RECIPE IDEAS"
        title="Recipes to try with your chillies."
      >
        Keep the recipes you want to try with your chillies: a photo of a page,
        a screenshot or a note.
      </PageHeading>
      <section className="panel files-panel">
        <div className="files-toolbar">
          <h2>
            Your ideas <span className="count">{files.data?.length ?? 0}</span>
          </h2>
          <label
            className={"primary upload-button " + (busy ? "disabled" : "")}
          >
            <Plus size={17} />
            {busy ? "Saving…" : "Add an idea"}
            <input
              type="file"
              aria-label="Add a recipe idea"
              accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
                event.target.value = "";
              }}
            />
          </label>
        </div>
        {error && <Notice error>{error}</Notice>}
        {message && <Notice>{message}</Notice>}
        {files.isPending ? (
          <p role="status">Loading your recipe ideas…</p>
        ) : files.isError ? (
          <Notice error>
            We cannot load your recipe ideas right now.{" "}
            <button
              className="text-button"
              onClick={() => void files.refetch()}
            >
              Try again
            </button>
          </Notice>
        ) : files.data.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">
              <BookOpen size={36} />
            </span>
            <h3>No recipe ideas yet.</h3>
            <p>
              Add the first recipe you want to try with your chillies.
              <br />
              Only you can see the ideas you keep here.
            </p>
            <span className="field-hint">
              Photo, screenshot, PDF or text note · up to 2 MB each
            </span>
          </div>
        ) : (
          <ul className="idea-grid">
            {files.data.map((file) => (
              <li key={file.name} className="idea-card">
                <div className="idea-picture">
                  <IdeaPicture name={file.name} type="Note" />
                </div>
                <div className="idea-body">
                  <strong>{ideaTitle(file.name)}</strong>
                  <small>
                    Saved{" "}
                    {shownDate(file.createdAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                    })}
                  </small>
                  <div className="idea-actions">
                    <button
                      className="icon-button"
                      aria-label={"Download " + ideaTitle(file.name)}
                      onClick={() => void download(file.name)}
                    >
                      <Download size={19} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={"Remove " + ideaTitle(file.name)}
                      onClick={() => setRemoveName(file.name)}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="under-panel">
        <ShieldCheck size={16} />
        Private to you. Up to 100 ideas shown, newest first.
      </p>
      {removeName && (
        <dialog
          ref={dialog}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="remove-title"
          className="modal"
          onCancel={() => setRemoveName(null)}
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
          <h2 id="remove-title">Remove this recipe idea?</h2>
          <p>
            “{ideaTitle(removeName)}” will be permanently removed. Keep a copy
            first if you need it.
          </p>
          <div className="modal-actions">
            <button
              autoFocus
              className="secondary"
              onClick={() => setRemoveName(null)}
            >
              Keep it
            </button>
            <button
              disabled={busy}
              className="danger"
              onClick={() => void remove(removeName)}
            >
              Remove idea
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
