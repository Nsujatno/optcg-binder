## Frontend App

### Routes and email authentication

The Next.js app serves the browser pages and the Supabase email confirmation handler. The handler writes the session cookie on the binder site's origin. FastAPI serves the catalog and recommendation APIs under `/_/backend` on Vercel.

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `frontend/.env.local` for local development and in Vercel for deployment. In Supabase Authentication URL Configuration, set the Site URL to `https://www.optcgbinder.app` and allow `https://www.optcgbinder.app/auth/confirm` and `http://localhost:3000/auth/confirm`. Set the Confirm signup email link to use the token hash and the confirmation URL sent by the signup form.

```html
<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=email">Confirm your email</a>
```

For a `localhost` confirmation URL, open the email on the computer running Next.js. Supabase's default confirmation link also works when opened in the same browser and origin that submitted signup, since it uses the browser's code verifier.

### Test Supabase changes before merging

Docker Desktop runs the local Supabase services. The frontend still runs through Next.js. A fresh local stack applies the SQL migrations from your current checkout.

1. Open Docker Desktop and wait for the engine to start. Then open Git Bash and run:

   ```bash
   cd /c/Users/natha/one-piece-binder
   npx supabase start
   ```

2. If the local stack is already running and you added a migration, run `npx supabase migration up` from the repo root. Run `npx supabase status` and copy the local **Publishable** key.

3. In the same Git Bash window, start the frontend with the local URL and key. These exports apply to this shell and keep the existing `frontend/.env.local` available for your regular setup.

   ```bash
   export NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321"
   export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="PASTE_LOCAL_KEY_HERE"
   npm run dev:frontend
   ```

4. Open [the local binder](http://127.0.0.1:3000) and test the feature you changed. Use a fresh email and password to test onboarding. Local Google sign-in requires separate provider configuration.

For signup and binder changes, check both **Continue** and **Skip** with fresh accounts, then sign back in to verify the survey stays dismissed. Copy a guest binder with a page and artwork into an account. Edit the account copy and reload to verify that the edit saved. Sign out and check that the guest original still has its own pages, cards, and artwork.

Use a deployed preview connected to a Supabase preview branch to test [live PostHog events](ANALYTICS.md#production-verification). Merging to `main` applies the committed migrations to the hosted Supabase project.

### [frontend/package.json](C:/Users/natha/one-piece-binder/frontend/package.json)
Declares the Next.js frontend dependencies (`next`, `react`, `@phosphor-icons/react`, `@vercel/analytics`) and scripts. It is the package boundary for the planner UI application.

### [frontend/app/page.tsx](C:/Users/natha/one-piece-binder/frontend/app/page.tsx)
This is the App Router entry page for the site. It mounts the planner and the small-screen notice.

### [frontend/app/layout.tsx](C:/Users/natha/one-piece-binder/frontend/app/layout.tsx)
Defines the global HTML shell, Geist fonts, and metadata for the Next.js app. It wraps every route and provides the base document structure.

### [frontend/app/globals.css](C:/Users/natha/one-piece-binder/frontend/app/globals.css)
Contains the global Tailwind import, neutral dark surface tokens (`#000000`, `#131209`, `#181818`, `#1F1F1F`, `#272727`, `#313131`), `@layer base` resets, named typography style classes (`heading-*`, `title-*`, `body-*`, `button-*`, `caption-*`), motion/focus utilities, and neutral scrollbar styling.

### [frontend/app/privacy/page.tsx](C:/Users/natha/one-piece-binder/frontend/app/privacy/page.tsx)
Renders the Privacy policy page linked from the left pages panel footer, with a link back to the binder editor.

### [frontend/app/terms/page.tsx](C:/Users/natha/one-piece-binder/frontend/app/terms/page.tsx)
Renders the Terms of use page linked from the left pages panel footer, with a link back to the binder editor.

## Planner UI

### [frontend/components/planner-app.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner-app.tsx)
Top-level client composition component for the planner experience. Renders the full-height three-pane editor on screens at least 1024 pixels wide, with the left pages panel, center toolbar and canvas, right context inspector, planner modals, and toasts.

### [frontend/components/planner/pages-panel.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/pages-panel.tsx)
Renders the fixed left pages panel with the OPTCG Binder wordmark, the binder switcher dropdown (including New, Rename, Duplicate, and Delete binder actions and modals), live mini page thumbnails showing real cards and Michi art, per-page `⋯` action menus (Duplicate page, Delete page), the Add page button, and footer links (About / credits, Privacy, Terms).

### [frontend/components/planner/planner-toolbar.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/planner-toolbar.tsx)
Renders the top editor toolbar above the canvas. Displays previous/next page navigation (`Page X of Y`), active page total value, the `Fit / 100%` canvas zoom toggle, the Grid size dropdown with resize validation feedback, primary Add cards button, Download button, and a `⋯` menu for Import JSON, Export JSON, and Clear page.

### [frontend/components/planner/planner-canvas/index.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/planner-canvas/index.tsx)
Acts as the planner canvas composition module. Uses the binder background color solely for the canvas desk behind the active page, measures the canvas viewport with `ResizeObserver` to scale the full binder page proportionally in Fit mode (capped at 100%) or render at full size in 100% mode, isolates the canvas stacking context, and composes the Michi art layer and card slot grid into the main editing surface.

### [frontend/components/planner/planner-canvas/art-layer.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/planner-canvas/art-layer.tsx)
Defines the planner canvas Michi art layer module. Renders placed art regions, white selection state, drag behavior, span indicator, and region deletion controls.

### [frontend/components/planner/planner-canvas/slot-grid.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/planner-canvas/slot-grid.tsx)
Defines the planner canvas slot grid module. Clicking an empty slot selects it without opening a modal, while hovering reveals direct 1-click actions (Add card, Michi art, and What matches? when eligible) without interfering with card/art drag-and-drop. Filled card slots show white selection rings and a compact top-right `×` remove shortcut on hover.

### [frontend/components/planner/inspector-sidebar.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/inspector-sidebar.tsx)
Always-on right context inspector with four states: Binder style (Binder background and Page background controls + hint) when nothing is selected, Card details with a large card preview (Replace card and Remove card), Empty slot actions (Add card, Upload Michi art, and Visual matches), and Michi art preview (Edit image and Remove image). Supports closing selection with `×` or `Esc` when no modal is open.

### [frontend/components/planner/empty-slot-panel.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/empty-slot-panel.tsx)
Renders the Visual matches (`What matches here?`) section inside the empty-slot inspector state, including skeleton loaders and one-click card placement.

### [frontend/components/planner/theme-color-control.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/theme-color-control.tsx)
Provides preset color swatches, saved swatches, and a custom color wheel picker modal for Binder background and Page background colors.

### [frontend/components/planner/set-cards-modal.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/set-cards-modal.tsx)
Unified card catalog modal for bulk page-fill mode and targeted single-slot mode. Includes a visible Search button, categorized set sidebar, skeleton loading tiles, selected-card checkmarks, On page indicators, and a sticky selection footer in bulk mode.

### [frontend/components/planner/crop-modal.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/crop-modal.tsx)
Provides the modal workflow for configuring uploaded Michi art spans, crop offsets, zoom, rotation, flip, and fit mode before committing artwork to the page.

### [frontend/components/planner/download-modal.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/download-modal.tsx)
Lets the user export the active page, the active binder, or all binders as PNG images.

### [frontend/components/planner/clear-page-modal.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/clear-page-modal.tsx)
Confirms destructive page reset operations before clearing card placements and Michi art from the active page.

### [frontend/components/planner/delete-page-modal.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/delete-page-modal.tsx)
Confirms permanent deletion of a specific binder page before removing it from the active binder.

### [frontend/components/planner/about-modal.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/about-modal.tsx)
Displays One Piece TCG asset attribution, API credits, and local storage notes when opened from the left panel footer.

### [frontend/components/planner/small-screen-notice.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/small-screen-notice.tsx)
Asks users on viewports narrower than 1024 pixels to switch to a larger screen.

### [frontend/components/planner/toast-stack.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/toast-stack.tsx)
Displays dismissible bottom-right status and error notifications.

### [frontend/components/planner/catalog-sidebar.tsx](C:/Users/natha/one-piece-binder/frontend/components/planner/catalog-sidebar.tsx)
Legacy catalog sidebar component retained in the repository, unmounted in the current planner shell.

## Planner State and Hooks

### [frontend/hooks/use-planner-state.ts](C:/Users/natha/one-piece-binder/frontend/hooks/use-planner-state.ts)
Composes the specialized planner hooks into a single interface consumed by the UI. Its role is coordination rather than owning detailed business logic itself.

### [frontend/hooks/catalog/index.ts](C:/Users/natha/one-piece-binder/frontend/hooks/catalog/index.ts)
Acts as the catalog composition hook. It combines the catalog fetch module with the catalog modal module into the planner-facing catalog interface.

### [frontend/hooks/catalog/fetch.ts](C:/Users/natha/one-piece-binder/frontend/hooks/catalog/fetch.ts)
Defines the catalog fetch module. It owns set loading, per-source card caching, loading state, error reporting, and the backend fetch adapters for set cards and name-search results.

### [frontend/hooks/catalog/modal.ts](C:/Users/natha/one-piece-binder/frontend/hooks/catalog/modal.ts)
Defines the catalog modal module. It owns modal mode resolution (bulk vs single-slot), modal reset-on-open behavior, active source state, and the modal set/search loading flows.

### [frontend/hooks/use-layout-manager.ts](C:/Users/natha/one-piece-binder/frontend/hooks/use-layout-manager.ts)
Acts as the React seam for binder editing. It wires planner editor modules to React state, persistence effects, and UI-facing actions for binders/pages/slots, including add/duplicate/delete page, clear-page, and direct clear-slot-by-id operations.

### [frontend/hooks/use-art-placement.ts](C:/Users/natha/one-piece-binder/frontend/hooks/use-art-placement.ts)
Encapsulates image upload, crop draft state, art-region validation, and placement/edit/delete logic.

### [frontend/hooks/use-slot-recommendations.ts](C:/Users/natha/one-piece-binder/frontend/hooks/use-slot-recommendations.ts)
Owns the `What matches here?` UI flow for empty slots on eligible pages. It builds the current page context, calls the backend recommendation endpoint, manages the open/close state of the recommendation panel, and applies a chosen suggestion into the selected slot.

## Shared Frontend Logic

### [frontend/lib/types.ts](C:/Users/natha/one-piece-binder/frontend/lib/types.ts)
Defines the shared TypeScript domain models for cards, sets, themes, layouts, pages, assets, and art regions. It provides the common type contract across the planner, hooks, and API layer.

### [frontend/lib/planner.ts](C:/Users/natha/one-piece-binder/frontend/lib/planner.ts)
Contains planner-specific constants and utility functions such as grid-size lookup, slot helpers, local storage keys, and asset conversion. Its role is shared planner infrastructure that should not live inside React components.

### [frontend/lib/planner-layout-editor.ts](C:/Users/natha/one-piece-binder/frontend/lib/planner-layout-editor.ts)
Defines the planner layout editor module for binder mutations. It owns pure binder/page/slot/theme/import/export/card-snapshot operations, including `deletePageFromLayout` and `clearPagePlacementsAndArt`.

### [frontend/lib/planner-layout-selectors.ts](C:/Users/natha/one-piece-binder/frontend/lib/planner-layout-selectors.ts)
Defines the planner layout selector module. It owns derived planner lookups such as active binder selection, occupied art slots, available slots, grid-size validation maps, and placement-backed card resolution.

### [frontend/lib/catalog-sample.ts](C:/Users/natha/one-piece-binder/frontend/lib/catalog-sample.ts)
Provides a local fallback sample catalog for development or API failure cases. It ensures the planner can still function when the external card source is unavailable.

### [frontend/lib/api-client.ts](C:/Users/natha/one-piece-binder/frontend/lib/api-client.ts)
Provides typed frontend wrappers for calling the separate backend service. Its role is to keep raw endpoint strings and request mechanics out of the React hooks and UI components, including the AI slot recommendation request.
