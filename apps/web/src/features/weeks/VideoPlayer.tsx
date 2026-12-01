import { captureMode } from "../../lib/capture";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { bundledWeekMedia, weekMedia } from "./media";
import { Captions } from "lucide-react";
import { Notice } from "../../ui/primitives";
import type { Week } from "../../../../../packages/contracts/src";
export function VideoPlayer({ video }: { video: Week["video"] }) {
  const element = useRef<HTMLVideoElement>(null);
  const captionsPath =
    captureMode && video.captions === "/weeks/practice-video.vtt"
      ? "/weeks/practice-video-capture.vtt"
      : (video.captions ?? "");

  const [captionsOn, setCaptionsOn] = useState(false);
  const [broken, setBroken] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const paths = [
    ...video.sources.map(({ src }) => src),
    video.poster ?? "",
    captionsPath,
  ].filter(bundledWeekMedia);
  const media = useQuery({
    queryKey: ["weekVideo", paths],
    enabled: paths.length > 0,
    queryFn: async ({ signal }) =>
      Promise.all(
        paths.map(async (path) => ({
          path,
          blob: await weekMedia(path, signal),
        })),
      ),
  });
  useEffect(() => {
    if (!media.data) return;
    const next = Object.fromEntries(
      media.data.map(({ path, blob }) => [path, URL.createObjectURL(blob)]),
    );
    setUrls(next);
    return () => Object.values(next).forEach((url) => URL.revokeObjectURL(url));
  }, [media.data]);
  const mediaUrl = (path: string) =>
    bundledWeekMedia(path) ? urls[path] : path;
  const sources = video.sources.filter(({ src }) => mediaUrl(src));
  const last = sources.length - 1;
  const [customCaptions, setCustomCaptions] = useState("");
  useEffect(() => {
    if (!video.captionsText) {
      setCustomCaptions("");
      return;
    }
    const url = URL.createObjectURL(
      new Blob([video.captionsText], { type: "text/vtt" }),
    );
    setCustomCaptions(url);
    return () => URL.revokeObjectURL(url);
  }, [video.captionsText]);
  const captionsUrl = customCaptions || mediaUrl(captionsPath);
  useEffect(() => {
    const track = element.current?.textTracks[0];
    if (!track) return;
    track.mode = captionsOn ? "showing" : "hidden";
    const sync = () => setCaptionsOn(track.mode === "showing");
    element.current?.textTracks.addEventListener("change", sync);
    return () =>
      element.current?.textTracks.removeEventListener("change", sync);
  }, [captionsOn, captionsUrl]);
  return (
    <>
      <div className="video-frame">
        <video
          key={sources.map(({ src }) => mediaUrl(src)).join(",")}
          ref={element}
          controls
          preload="metadata"
          playsInline
          poster={mediaUrl(video.poster ?? "")}
          aria-label={video.title}
          onError={() => setBroken(true)}
          onLoadedData={() => setBroken(false)}
        >
          {sources.map((source, index) => (
            <source
              key={source.src}
              src={mediaUrl(source.src)}
              type={source.type}
              onError={index === last ? () => setBroken(true) : undefined}
            />
          ))}
          {captionsUrl && (
            <track
              key={captionsUrl}
              kind="captions"
              src={captionsUrl}
              srcLang="en"
              label="English"
            />
          )}
        </video>
      </div>
      {(broken || media.isError) && (
        <Notice error>
          The video won’t play right now. Try again in a moment. The recipe on
          this page has every step.{" "}
          <button
            type="button"
            className="notice-action"
            onClick={() => {
              setBroken(false);
              if (media.isError) void media.refetch();
              else element.current?.load();
            }}
          >
            Try again
          </button>
        </Notice>
      )}
      <div className="video-controls">
        <button
          type="button"
          className="secondary"
          aria-pressed={captionsOn}
          onClick={() => setCaptionsOn(!captionsOn)}
        >
          <Captions size={18} aria-hidden="true" />
          {captionsOn ? "Captions on" : "Captions off"}
        </button>
        <span className="media-note">
          {captionsOn
            ? "The words show on the video as they are said."
            : "Turn captions on to read along."}
        </span>
      </div>
    </>
  );
}
