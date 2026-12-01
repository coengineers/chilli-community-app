# Make the base app your own

The default is CoEngineers, matching the approved warm editorial LMS and CRM. Brand identity is separate from account, file and business behaviour.

Edit **apps/web/src/brand.ts**. This is the only file you need for the app name, wordmark, optional logo, illustration, sign-in introduction, footer, palette and font roles.

For example, set name to your reviewed business name, set wordmarkAccent to an empty string, and place your logo in apps/web/public/brand. Set logoUrl to /brand/your-logo.svg. Keep untrusted customer-uploaded SVGs out of public brand assets.

The default palette uses paper #FBFAF8, warm chrome #F2EFE8, charcoal #232421 and orange #F7931A with dark text. It uses the same self-hosted Space Grotesk, Inter and JetBrains Mono families as the LMS/CRM. Font files and artwork are local; the app does not depend on those repositories at runtime.

When replacing colours, change the whole semantic set together. Check text contrast, primary-button text, focus and input boundaries. Run pnpm verify and review desktop/mobile screens. Do not change success/error colours to match a brand: they communicate status.

A product may replace the illustration or set illustrationUrl to an empty string. No source-code colour hunt or changes to product logic should be needed. Future product pages must consume the semantic CSS variables rather than hard-coded colours.

## Self-hosted fonts

The base app carried these fonts over from the CoEngineers CRM. Each font is under the SIL Open Font License 1.1. Preserve its full notice with any redistributed copy.

| Font file | Bundled notice | Upstream notice |
| --- | --- | --- |
| [Inter-Variable.woff2](../apps/web/public/fonts/Inter-Variable.woff2) | [Inter-OFL.txt](../apps/web/public/fonts/Inter-OFL.txt) | [Inter](https://raw.githubusercontent.com/rsms/inter/v4.0/LICENSE.txt) |
| [SpaceGrotesk-Variable.woff2](../apps/web/public/fonts/SpaceGrotesk-Variable.woff2) | [SpaceGrotesk-OFL.txt](../apps/web/public/fonts/SpaceGrotesk-OFL.txt) | [Space Grotesk](https://raw.githubusercontent.com/google/fonts/main/ofl/spacegrotesk/OFL.txt) |
| [JetBrainsMono-Variable.woff2](../apps/web/public/fonts/JetBrainsMono-Variable.woff2) | [JetBrainsMono-OFL.txt](../apps/web/public/fonts/JetBrainsMono-OFL.txt) | [JetBrains Mono](https://raw.githubusercontent.com/google/fonts/main/ofl/jetbrainsmono/OFL.txt) |

## CoEngineers assets

CoEngineers authorised publication of its assets in this course repository on 1 December 2026.

© CoEngineers. Published here with permission for learning from this repository; not for reuse in other products.

See the [repository notice](../NOTICE) for the application code terms.

### Brand artwork

The base app copied the workbench image from the CoEngineers LMS, where it was named `plate-workbench.webp`.

- [workbench.webp](../apps/web/public/brand/workbench.webp)

The [RoughIcon component](../apps/web/src/ui/RoughIcon.tsx) adapts hand-drawn icons from the CoEngineers CRM.

### Architecture diagrams

These diagrams and their editable Excalidraw sources come from the CoEngineers base app documentation.

- [dependency-boundaries.excalidraw](../docs/architecture/dependency-boundaries.excalidraw)
- [dependency-boundaries.svg](../docs/architecture/dependency-boundaries.svg)
- [how-the-app-works.excalidraw](../docs/architecture/how-the-app-works.excalidraw)
- [how-the-app-works.svg](../docs/architecture/how-the-app-works.svg)
