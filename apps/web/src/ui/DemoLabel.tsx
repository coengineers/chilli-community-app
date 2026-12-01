import { captureMode } from "../lib/capture";
import { useEffect, useState } from "react";
import { config, demoRefusedEvent } from "../lib/client";
import { demoMessage } from "../../../../packages/config/src";

/** The public demo: a small label on every page, and a line when someone tries to change something. */
export function DemoLabel() {
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      setRefused(true);
      clearTimeout(timer);
      timer = setTimeout(() => setRefused(false), 6000);
    };
    window.addEventListener(demoRefusedEvent, show);
    return () => {
      window.removeEventListener(demoRefusedEvent, show);
      clearTimeout(timer);
    };
  }, []);
  if (!config.demo || captureMode) return null;
  return (
    <>
      {refused && (
        <div className="demo-refused" role="alert">
          {demoMessage}
        </div>
      )}
      <div className="demo-label" role="note">
        Demo: made-up members and posts. Simulated for the course.
      </div>
    </>
  );
}
