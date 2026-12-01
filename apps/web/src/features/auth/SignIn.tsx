import { captureMode } from "../../lib/capture";
import { useState, type FormEvent } from "react";
import { Layers, ArrowRight } from "lucide-react";
import { auth, config, signInLinkProblem } from "../../lib/client";
import { Notice } from "../../ui/primitives";
import { Brand } from "../../ui/Brand";
import { brand } from "../../brand";
export function SignIn() {
  const [mode, setMode] = useState<"signin" | "signup" | "recover" | "link">(
    config.local && !signInLinkProblem ? "signin" : "link",
  );
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(
    signInLinkProblem
      ? "That sign-in link has expired or was already used. Ask for a new one below."
      : "",
  );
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
        // Members only: a link never makes a new account (no purchase, no way in).
        const { error: linkError } = await auth.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: location.origin,
          },
        });
        const refused =
          linkError &&
          (linkError.status ?? 0) >= 400 &&
          (linkError.status ?? 0) < 429;
        if (linkError && !refused)
          setError("We couldn’t send a link right now. Try again later.");
        else
          setMessage(
            "If that email belongs to a member, a sign-in link is on its way.",
          );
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
            ? await auth.auth.signUp({ email, password })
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
      else if (
        mode === "signup" &&
        !("session" in result.data && result.data.session)
      )
        setMessage("Check your email to finish creating your account.");
    } catch {
      setError("We cannot connect right now. Please try again.");
    } finally {
      setPending(false);
    }
  }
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
              ? "Create an account to try your new starting point."
              : mode === "recover"
                ? "We’ll send you a link to reset your password."
                : mode === "link"
                  ? brand.signInDescription
                  : brand.signInDescription}
          </p>
          {!config.local && mode !== "link" && (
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
          {(config.local || mode === "link") && (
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
          {config.local && mode !== "link" && (
            <p className="auth-switch">
              {mode === "signin"
                ? "First time here? "
                : "Already have an account? "}
              <button
                className="text-button"
                onClick={() => {
                  setMode(mode === "signin" ? "signup" : "signin");
                  setError("");
                  setMessage("");
                }}
              >
                {mode === "signin" ? "Create an account" : "Sign in"}
              </button>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
