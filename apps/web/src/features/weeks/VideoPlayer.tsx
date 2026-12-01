import { captureMode } from "../../lib/capture";
import { useEffect, useRef, useState } from "react";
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
  const last = video.sources.length - 1;
  // Captions the founder added as text are given to the player as a file made on this device.
  const [captionsUrl, setCaptionsUrl] = useState(captionsPath);
  useEffect(() => {
    if (!video.captionsText) return setCaptionsUrl(captionsPath);
    const url = URL.createObjectURL(
      new Blob([video.captionsText], { type: "text/vtt" }),
    );
    setCaptionsUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [captionsPath, video.captionsText]);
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
          ref={element}
          controls
          preload="metadata"
          playsInline
          poster={video.poster}
          aria-label={video.title}
          onError={() => setBroken(true)}
          onLoadedData={() => setBroken(false)}
        >
          {video.sources.map((source, index) => (
            <source
              key={source.src}
              src={source.src}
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
      {broken && (
        <Notice error>
          The video won’t play right now. Try again in a moment. The recipe on
          this page has every step.{" "}
          <button
            type="button"
            className="notice-action"
            onClick={() => {
              setBroken(false);
              element.current?.load();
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
