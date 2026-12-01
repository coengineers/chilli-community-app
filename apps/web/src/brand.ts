// Change this file to give an independent learner copy its own identity.
// Assets are owned by the copy under apps/web/public/brand.
export const brand = {
  name: "CoEngineers",
  appLabel: "Your business",
  wordmarkAccent: "Co",
  logoUrl: null as string | null,
  illustrationUrl: "/brand/workbench.webp",
  signInHeading: "Build something useful.",
  signInDescription:
    "Your starting point for a business app. A place to try, learn and build with confidence.",
  footer: "A starting point from CoEngineers.",
  theme: {
    canvas: "#fbfaf8",
    surface: "#ffffff",
    chrome: "#f2efe8",
    text: "#232421",
    muted: "#696961",
    accent: "#f7931a",
    accentText: "#101014",
    accentHover: "#ed8811",
    accentInk: "#8b4b07",
    focus: "#a35809",
    line: "#e9e7e1",
    inputBorder: "#8c8980",
    displayFont: '"Space Grotesk", system-ui, sans-serif',
    bodyFont: '"Inter", system-ui, sans-serif',
    monoFont: '"JetBrains Mono", ui-monospace, monospace',
  },
};
export function applyBrand() {
  for (const [key, value] of Object.entries(brand.theme)) {
    const cssName = key.replace(
      /[A-Z]/g,
      (letter) => "-" + letter.toLowerCase(),
    );
    document.documentElement.style.setProperty("--" + cssName, value);
  }
  document.title = brand.appLabel + " · " + brand.name;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", brand.theme.canvas);
}
