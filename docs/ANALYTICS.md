# OPTCG Binder analytics

Next.js 16 loads PostHog from `frontend/instrumentation-client.ts` in the browser. Initialization requires both `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST`, a production build, and a non-loopback hostname. The existing Vercel Analytics integration also runs. [PostHog Next.js setup](https://posthog.com/docs/libraries/next-js)

PostHog captures one landing `$pageview`, then observes pathname changes through the History API. It sends `$pageleave` on browser exit when available and attaches previous-page timing to client-side pageviews. Button and link clicks produce `$autocapture`. Browser local storage keeps the anonymous distinct ID across visits, and the SDK assigns session IDs. Person profiles, session replay, heatmaps, web vitals, performance capture, error tracking, dead clicks, and feature flag requests are disabled.

## Event reference

`quantity`, counts, `row_span`, and `column_span` are numbers. `is_bulk` is a boolean. Other properties are strings, except `card_ids`, an array of strings. Properties marked `?` are optional.

| Event | Trigger | Properties |
| --- | --- | --- |
| `binder_created` | New binder is added by the user | `binder_layout`, `page_count`, `card_count`, `quantity`, `is_bulk` |
| `binder_deleted` | Confirmed deletion removes a binder | `binder_layout`, `page_count`, `card_count`, `quantity`, `is_bulk` for the removed binder |
| `binder_duplicated` | A copy is added | `binder_layout`, `page_count`, `card_count`, `quantity`, `is_bulk` for the copy |
| `binder_renamed` | A different nonempty name is saved | `binder_layout`, `page_count`, `card_count`, `quantity`, `is_bulk` |
| `page_created` | Add page succeeds or a user-created binder gets its first page | `page_layout`, `page_count`, `quantity`, `is_bulk`, `action_source` (`add_page` or `new_binder`) |
| `page_deleted` | Confirmed deletion removes a page | `page_layout`, remaining `page_count`, removed `card_count` and `art_count`, `quantity`, `is_bulk` |
| `page_duplicated` | A copy is inserted after the source page | `page_layout`, updated `page_count`, copied `card_count` and `art_count`, `quantity`, `is_bulk` |
| `page_layout_changed` | The grid changes successfully across the binder | `page_layout`, `previous_page_layout`, `page_count`, `quantity`, `is_bulk` |
| `page_cleared` | Confirmed clear removes cards or art from a page | `page_layout`, removed `card_count` and `art_count` |
| `card_added` | A slot placement fills an empty slot, or a bulk confirmation fills available slots | `page_layout`, `quantity`, `is_bulk`, `card_ids`, `action_source`, optional single-card metadata |
| `card_removed` | A filled slot is cleared from the canvas or inspector | `page_layout`, `quantity`, `is_bulk`, `action_source` (`canvas` or `inspector`), optional card metadata |
| `card_replaced` | A different card fills an occupied slot from the catalog, a visual match, or an external drop | `page_layout`, `quantity`, `is_bulk`, `action_source`, optional incoming card metadata |
| `card_viewed` | Selecting a filled slot opens its card details in the inspector | `page_layout`, `action_source` (`canvas`), optional card metadata |
| `card_moved` | A valid canvas drop moves a card or swaps two slots | `page_layout`, `quantity`, `is_bulk`, `move_type` (`move` or `swap`), optional dragged card metadata |
| `card_searched` | A submitted name search produces its current results, including zero results or cached results | `result_count`, `action_source` (`bulk_catalog` or `slot_catalog`) |
| `filter_applied` | Selecting a set successfully loads or displays its cached cards | `filter_type` (`set`), `filter_value?` (catalog set code), `result_count`, `action_source` (`bulk_catalog` or `slot_catalog`) |
| `visual_matches_loaded` | The latest visual match request returns successfully | `page_layout`, `result_count` |
| `binder_customized` | Binder background changes | `binder_layout`, `page_count`, `card_count`, `customization_type` (`binder_background`), `color_source`, `preset_color?` |
| `page_customized` | The shared page background changes, or a placed Michi region is edited, moved, or removed | `page_layout`, `customization_type` (`page_background`, `michi_art_edited`, `michi_art_moved`, or `michi_art_removed`). Background changes include `page_count`, `color_source`, and `preset_color?`. Art changes include `row_span?`, `column_span?`, and `fit_mode?` |
| `michi_art_added` | A newly uploaded image is committed to the page as Michi art | `page_layout`, `row_span?`, `column_span?`, `fit_mode?`, `quantity`, `is_bulk` |
| `page_downloaded` | One or more PNG page downloads are initiated during an export | `quantity` of PNGs, `is_bulk`, `export_format`, `export_scope`, `export_status`, `page_layout?` |
| `binder_downloaded` | All PNG page downloads are initiated for at least one binder in a binder export | `quantity` of fully exported binders, `page_count` for those binders, `is_bulk`, `export_format`, `export_scope`, `export_status`, `binder_layout?` |
| `binders_imported` | An accepted JSON backup is applied to the editor | `quantity` of binders, `page_count`, `card_count`, `is_bulk`, `import_format` (`json`) |
| `binder_backup_downloaded` | A JSON backup download is initiated | `quantity` of binders in the backup, `page_count`, `is_bulk`, `export_format` (`json`) |

Layout codes are `1x1`, `2x2`, `3x3`, and `4x4`. The grid size and page background apply to every page in a binder. Card metadata consists of `card_id?`, `card_set?`, `card_rarity?`, and `card_type?`. Card IDs use public catalog codes, so art variants of the same card can share a code. Placement sources are `slot_catalog`, `bulk_catalog`, `visual_match`, and `card_drop`. `color_source` labels palette matches as `preset` and other colors as `custom`. `preset_color` only contains a built-in palette value. `fit_mode` is `fill` or `contain`.

### Counting rules

- Edits are measured when the editor accepts them. The app writes changes to browser storage separately. Hydration, the automatically provisioned starter binder, and rerenders emit no creation events. A user-created binder contributes one first page to `page_created`. Copies and imports have their own events. Binder and page deletion and page clear report affected contents on their own events.
- `card_added` fires once per successful placement action. The bulk picker uses `is_bulk: true` even for one placement, and `quantity` counts slots actually filled. `card_ids` contains one known public code per placement, including repeats. It may be shorter than `quantity` when catalog metadata is unavailable. Replacements and moves use their own events. A swap affects two slots. Layout changes use `quantity` for the number of resized pages. JSON operations use `is_bulk: true` when they affect more than one binder.
- PNG events use `export_format: png` and `export_scope` of `current_page`, `current_binder`, or `all_binders`. A single export action emits one `page_downloaded` total for all initiated PNGs and, where applicable, one `binder_downloaded` total for fully initiated binders. `export_status` is `partial` when some expected pages failed. A failure before the first initiation produces neither event. A binder-scope export is bulk for PNG pages. `all_binders` is bulk for binders and omits the layout fields. A browser download initiation confirms that encoding succeeded and the download link was activated. The browser exposes no confirmation that the file reached disk.
- The app has no page reordering, sort control, custom card upload, or binder sharing flow. Michi art is placed on the page as art. Its event measures committed placement, so abandoned uploads do not count.

## Autocapture and privacy

Filter `$autocapture` by `ui_action`. Marked controls use a stable `data-attr` and send the same constant as `ui_action` through PostHog's explicit capture attribute. Examples include `create-binder`, `rename-binder`, `duplicate-binder`, `delete-binder`, `add-page`, `delete-page`, `change-layout`, `add-card`, `add-cards-to-page`, `remove-card`, `search-cards`, `filter-cards`, `save-michi-art`, `request-visual-matches`, `download-page`, `download-binder`, and `download-all-binders`.

The SDK masks all DOM text and element attributes. Sensitive inputs, image previews, and filenames are marked to skip autocapture. The send filter keeps only the expected event fields and anonymous browser, session, route, and attribution context. It strips query strings, hashes, URL credentials, referrer paths, search keywords, advertising click IDs, and person properties. Unknown app paths are grouped under `/other`. GeoIP enrichment is disabled on each event. Public campaign slugs in `utm_source`, `utm_medium`, `utm_campaign`, and `utm_content` are kept as event and session entry properties. Use short public labels made of letters, digits, hyphens, and underscores. Email addresses, long digit runs, free-text values, and `utm_term` are dropped. [PostHog Web SDK configuration](https://posthog.com/docs/libraries/js/config)

## Measuring usage in PostHog

| Metric | Measurement |
| --- | --- |
| New binders, new pages, and added cards | In Trends, select `binder_created`, `page_created`, or `card_added` and use **Sum** on `quantity`. To include copies in binder totals, add `binder_duplicated.quantity`. To include copied pages, add `page_duplicated.quantity` and `binder_duplicated.page_count`. |
| Downloads | Sum `page_downloaded.quantity` for all initiated PNGs and `binder_downloaded.quantity` for fully exported binders. Use `binder_backup_downloaded` for JSON backups. Break down by `export_scope` or `export_status` for export behavior. |
| Unique users and averages | Use **Unique users** or `uniqExact(distinct_id)` in SQL. Divide each item's summed quantity by the distinct browsers that performed the action for an average per actor, or by distinct browsers with a `$pageview` in the same period for an average per visitor. Identity is per browser storage and can reset when that storage is cleared. |
| Feature and customization adoption | Compare event counts and unique browsers by custom event. Break down layouts by `page_layout` or `binder_layout`, and customization by `customization_type`, `color_source`, `preset_color`, `fit_mode`, `row_span`, or `column_span` where present. |
| Source and conversion | Funnel from `$pageview` on `/` → `binder_created` → `card_added` → `page_downloaded`. Break down the landing step by `$session_entry_utm_source` and use `$session_entry_referring_domain` for untagged traffic such as organic Google. Use `utm_source=tiktok` on TikTok links. Run a second funnel from visit → `card_added` → download to include people who use the starter binder. |
| Repeat building | In Retention, use `card_added` or `page_created` as the initial action and a later editor action as the return event. Use weekly intervals to measure repeat building across visits. |

For popular cards, count each array entry in a SQL insight. Summing the batch's full `quantity` against each card would inflate popularity. [PostHog array breakdowns](https://posthog.com/tutorials/array-filter-breakdown)

```sql
SELECT
    arrayJoin(JSONExtract(properties.card_ids ?? '[]', 'Array(String)')) AS card_id,
    count() AS placements
FROM events
WHERE event = 'card_added' AND timestamp >= now() - INTERVAL 30 DAY
GROUP BY card_id
ORDER BY placements DESC
```

## Signup and onboarding

The [OPTCG Signup and Onboarding dashboard](https://us.posthog.com/project/780008/dashboard/2458660) has guest and email signup funnels, signup attempts by method, email confirmation activity, onboarding outcomes and answers, and guest binder copies.

The guest funnel follows the guest editor, banner click, signup page, and account activation in the same browser. It includes both email and Google signups. The signup attempts chart measures form submissions separately.

| Activity | Events and counting rules |
| --- | --- |
| Guest editor | `guest_editor_opened` fires when the signed-out editor opens. `guest_edit_started` fires on its first accepted edit. `signup_cta_clicked` distinguishes the guest banner from the link on the sign-in page. |
| Signup and sign-in | `auth_flow_started`, `auth_submitted`, and `auth_failed` record opening, attempting, and failing the flow. The SDK sends `auth_submitted` immediately so it can reach PostHog during an OAuth redirect. Filter by `auth_intent` and, for attempts, `auth_method`. `account_signed_in` records successful password sign-in. |
| Confirmation | `signup_confirmation_requested` records an accepted email signup that requires confirmation. The callback records `auth_callback_opened` and either `auth_callback_completed` or `auth_callback_failed`. These events measure link use and verification. Inbox delivery is outside the app's visibility. |
| Account activation | `account_creation_completed` fires when a new account first opens the signed-in planner with analytics available. Supabase claims that milestone once per new account. |
| Survey | `onboarding_started` measures displays. `onboarding_selection_clicked` counts each click, including clicks on the already selected option. `onboarding_submit_clicked` records the attempted action. `onboarding_completed` stores the final `onboarding_source` and `onboarding_intent`. `onboarding_skipped` records dismissal, with `skip_saved` indicating whether the choice persisted. `onboarding_save_failed` counts unsuccessful saves. |
| Guest binder copies | `guest_import_shown`, `guest_import_started`, `guest_import_completed`, `guest_import_failed`, and `guest_import_deferred` report the number of affected binders as `binder_count`. |

The callback uses a short-lived cookie with the browser's anonymous PostHog identifiers to connect same-browser steps. Links opened elsewhere still contribute to confirmation totals. Callback payloads contain status labels and anonymous identifiers. Auth form values, credentials, confirmation tokens, and Supabase account IDs stay out of these events.

## Production verification

1. Open the deployed site with a fresh browser profile on a desktop viewport. Use a public test campaign label such as `utm_source=analytics_check`. Look for one `$pageview` on `/`, one per route change to Privacy or Terms, and a `$pageleave` when leaving the site. Confirm the distinct ID stays the same across visits from the same browser.
2. Create a binder, add a page, add two cards together, replace one, and choose a PNG download. In PostHog's activity feed, look for the matching success events. Confirm `card_added` has `quantity: 2`, replacement uses `card_replaced`, and a binder export reports both its PNG count and binder count. Reload the saved binder and check that no new creation events appear.
3. Inspect an autocaptured control for `ui_action`. In the event payload, check that a test binder name, card search text, uploaded filename, and unrelated URL parameters are absent. Confirm the test campaign and referrer domain are present when supplied and `$process_person_profile` is `false`.
4. After deploying the account analytics migration, use the guest banner to create a test account. Check the confirmation request, callback, and first activation in the activity feed. Click a survey option twice and continue. Compare the two click events with the single final answer. Sign in again and check that the account remains counted once.
5. Use the activity feed to confirm the deployed events reached the intended project. Local tests exercise capture with an offline SDK transport and cannot establish production ingestion.
