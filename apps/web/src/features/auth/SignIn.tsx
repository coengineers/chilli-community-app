import { captureMode } from "../../lib/capture";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Play,
  ShieldCheck,
  Sprout,
  UtensilsCrossed,
} from "lucide-react";
import { auth, config, signInLinkProblem } from "../../lib/client";
import { Notice } from "../../ui/primitives";
import { Brand } from "../../ui/Brand";
import { brand } from "../../brand";
export function SignIn() {
  const [mode, setMode] = useState<"signin" | "signup" | "recover" | "link">(
    (config.local || config.demo) && !signInLinkProblem ? "signin" : "link",
  );
  const joiningOpen = config.joining === "open" && !config.demo;
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(
    signInLinkProblem
      ? "That sign-in link has expired or was already used. Ask for a new one below."
      : "",
  );
  async function lookRound() {
    if (!config.demo) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/demo/session", { method: "POST" });
      if (!response.ok) throw new Error("DEMO_UNAVAILABLE");
      const session = (await response.json()) as {
        access_token: string;
        refresh_token: string;
      };
      const result = await auth.auth.setSession(session);
      if (result.error) throw result.error;
    } catch {
      setError("The demo could not open just now. Please try again.");
    } finally {
      setPending(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password") ?? "");
    if (mode === "link") {
      try {
        const { error: linkError } = await auth.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: joiningOpen,
            emailRedirectTo: location.origin + "/this-week",
          },
        });
        const refused =
          linkError &&
          (linkError.status ?? 0) >= 400 &&
          (linkError.status ?? 0) < 429;
        if (linkError && !refused)
          setError("We couldn’t send a link right now. Try again later.");
        else setMessage("A sign-in link is on its way to that email.");
      } catch {
        setError("We couldn’t send a link right now. Try again later.");
      } finally {
        setPending(false);
      }
      return;
    }
    try {
      const result =
        mode === "recover"
          ? await auth.auth.resetPasswordForEmail(email, {
              redirectTo: location.origin + "/account",
            })
          : mode === "signup"
            ? await auth.auth.signUp({
                email,
                password,
                options: { emailRedirectTo: location.origin + "/membership" },
              })
            : await auth.auth.signInWithPassword({ email, password });
      if (result.error)
        setError(
          mode === "signin"
            ? "We could not sign you in. Check your email and password."
            : "We could not complete that request. Please try again.",
        );
      else if (mode === "recover")
        setMessage(
          config.local
            ? "If that account exists, a recovery link is in the local email inbox."
            : "If that account exists, check your email for a recovery link.",
        );
      else if (mode === "signup") {
        if ("session" in result.data && result.data.session)
          location.assign("/membership");
        else setMessage("Check your email to finish creating your account.");
      }
    } catch {
      setError("We cannot connect right now. Please try again.");
    } finally {
      setPending(false);
    }
  }
  if (config.demo && mode === "signin")
    return (
      <Welcome
        pending={pending}
        error={error}
        onLookRound={() => void lookRound()}
      />
    );
  return (
    <div className="auth-page" role="main">
      <section className="auth-story">
        <a className="brand" href="/">
          <Brand />
        </a>

        <div className="auth-story-content">
          <h2>Windowsill to Plate</h2>
          <p>One clear thing to do this week.</p>
        </div>
        <span className="auth-credit">{brand.footer}</span>
      </section>
      <section className="auth-form-side">
        <div className="auth-card">
          <a className="brand auth-brand" href="/">
            <Brand />
          </a>
          {config.local && !captureMode && (
            <span className="preview-badge">
              <span />
              Local preview · practice accounts only
            </span>
          )}
          <h1>
            {mode === "signup"
              ? "A fresh start."
              : mode === "recover"
                ? "Let’s get you back in."
                : "Welcome back."}
          </h1>
          <p>
            {mode === "signup"
              ? "Create an account."
              : mode === "recover"
                ? "We’ll send you a link to reset your password."
                : mode === "link"
                  ? brand.signInDescription
                  : brand.signInDescription}
          </p>
          {config.demo && (
            <div className="demo-login">
              <h2>Demo login</h2>
              <button
                type="button"
                className="primary full"
                disabled={pending}
                onClick={() => void lookRound()}
              >
                Look round as a demo member <ArrowRight size={17} />
              </button>
            </div>
          )}
          {!config.local && !config.demo && mode === "signin" && (
            <button
              className="primary full"
              onClick={() =>
                void auth.auth
                  .signInWithOAuth({
                    provider: "github",
                    options: { redirectTo: location.origin },
                  })
                  .then(({ error }) => {
                    if (error) setError("Sign-in could not start. Try again.");
                  })
              }
            >
              Continue with GitHub <ArrowRight size={17} />
            </button>
          )}
          {(config.local || mode === "link" || mode === "signup") && (
            <form onSubmit={(event) => void submit(event)}>
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
              {mode !== "recover" && mode !== "link" && (
                <>
                  <div className="label-row">
                    <label htmlFor="password">Password</label>
                    {mode === "signin" && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          setMode("recover");
                          setError("");
                        }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete={
                      mode === "signup" ? "new-password" : "current-password"
                    }
                    minLength={mode === "signup" ? 12 : undefined}
                    required
                  />
                  {mode === "signup" && (
                    <small className="field-hint">
                      Use at least 12 characters.
                    </small>
                  )}
                </>
              )}
              <button className="primary full" disabled={pending}>
                {pending
                  ? "One moment…"
                  : mode === "signup"
                    ? "Create account"
                    : mode === "recover"
                      ? "Send recovery link"
                      : mode === "link"
                        ? "Email me a sign-in link"
                        : "Sign in"}
                <ArrowRight size={17} />
              </button>
            </form>
          )}
          {error && <Notice error>{error}</Notice>}
          {message && (
            <Notice>
              {message}
              {config.local && (mode === "recover" || mode === "link") && (
                <>
                  {" "}
                  <a
                    href="http://127.0.0.1:21923"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open local email inbox
                  </a>
                </>
              )}
            </Notice>
          )}
          {!config.demo && (
            <p className="auth-switch">
              {mode === "link" ? (
                <button
                  className="text-button"
                  onClick={() => {
                    setMode("signin");
                    setError("");
                    setMessage("");
                  }}
                >
                  {config.local
                    ? "Sign in with a password instead"
                    : "Sign in another way"}
                </button>
              ) : (
                <button
                  className="text-button"
                  onClick={() => {
                    setMode("link");
                    setError("");
                    setMessage("");
                  }}
                >
                  Email me a sign-in link instead
                </button>
              )}
            </p>
          )}
          {config.joining === "closed" && (
            <p className="auth-switch">
              Joining is closed. Founding places open after our checks.
            </p>
          )}
          {joiningOpen && mode !== "recover" && (
            <p className="auth-switch">
              {mode !== "signup"
                ? "First time here? "
                : "Already have an account? "}
              <button
                className="text-button"
                onClick={() => {
                  setMode(
                    mode === "signup"
                      ? config.local
                        ? "signin"
                        : "link"
                      : "signup",
                  );
                  setError("");
                  setMessage("");
                }}
              >
                {mode === "signup" ? "Sign in" : "Join Chilli Community"}
              </button>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

/** The public demo's front door: what the club is, what a member gets, and one button to look round. */
function Welcome({
  pending,
  error,
  onLookRound,
}: {
  pending: boolean;
  error: string;
  onLookRound: () => void;
}) {
  return (
    <div className="welcome" role="main">
      <div className="welcome-photo">
        <img
          src="/photos/windowsill-row.jpg"
          alt="A bright kitchen windowsill with a row of chilli plants in different pots, some with red chillies, a kettle and a mug behind."
          width={1200}
          height={900}
        />
      </div>
      <div className="welcome-body">
        <a className="brand" href="/">
          <Brand compact />
        </a>
        <h1>
          Bought a chilli plant and it died? Try again, with a recipe, a video
          and a small job every week.
        </h1>
        <p className="welcome-lead">
          For UK beginners who want to grow chillies
        </p>
        <h2>Windowsill to Plate</h2>
        <ul className="welcome-gets">
          <li>
            <span aria-hidden="true">
              <UtensilsCrossed size={20} />
            </span>
            A recipe and its video
          </li>
          <li>
            <span aria-hidden="true">
              <Play size={20} />
            </span>
            Show your windowsill
          </li>
          <li>
            <span aria-hidden="true">
              <Sprout size={20} />
            </span>
            One small job for your plant
          </li>
        </ul>
        <button
          type="button"
          className="primary full welcome-cta"
          disabled={pending}
          onClick={onLookRound}
        >
          Look round as a demo member <ArrowRight size={17} />
        </button>
        {error && <Notice error>{error}</Notice>}
        {config.joining === "closed" && (
          <p>Joining opens soon. Founding places open after our checks.</p>
        )}
        {!captureMode && (
          <p className="welcome-made-up">
            <ShieldCheck size={18} aria-hidden="true" />
            Look round as a member. Changes are disabled.
          </p>
        )}
      </div>
    </div>
  );
}
