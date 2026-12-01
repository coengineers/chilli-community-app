import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { applyBrand, brand } from "./brand";
applyBrand();
const root = createRoot(document.getElementById("root")!);
void import("./App")
  .then(({ App }) =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
  .catch((error: unknown) => {
    // "not-open-yet" is the app's own answer before it has its database (see packages/contracts).
    const notOpen = error instanceof Error && error.message === "not-open-yet";
    root.render(
      notOpen ? (
        <main className="startup-error">
          <h1>Chilli isn’t open yet.</h1>
          <p>
            The members’ app is still being set up. When it opens,{" "}
            {brand.founderName} will tell you how to get in.
          </p>
          <a href="https://chilli.example.test">Read about Chilli</a>
        </main>
      ) : (
        <main className="startup-error">
          <h1>We cannot connect right now.</h1>
          <p>Your work has not been changed. Try again in a moment.</p>
          <button onClick={() => location.reload()}>Try again</button>
        </main>
      ),
    );
  });
