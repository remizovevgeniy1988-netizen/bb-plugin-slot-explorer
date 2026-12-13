# The 25 main-window slots

`bb-plugin-slot-explorer` fills every surface in the Plugin Guide's
**app-shell** fixture. The number of a slot is its 1-based index in that
fixture's `surfaces` array, which is also the order used here and in
`slots.ts`. Each slot draws the same tiny badge: `[#N] slot-id · indicator`.
The indicator is the region, a live value, or a quick action.

Settings for all slots live in `localStorage` under
`bb.plugin.slot-explorer.enabled.v1`. Components read it with
`useSyncExternalStore`, so a toggle takes effect instantly and survives
restarts.

| # | Slot | What it does / where it appears | Registration |
|---|------|----------------------------------|--------------|
| 1 | `sidebar-navigation` | Badge above the sidebar rail; delegates to bb's bundled navigation so nothing is lost | `app.slots.experimental_sidebarNavigation({ id, title, component })` |
| 2 | `nav-panel` | Full **Slot Explorer** settings page in the sidebar and at `/plugins/slot-explorer/slot-explorer` | `app.slots.navPanel({ id, title, icon, path, component })` |
| 3 | `thread-row-status` | Status glyph on each visible thread row, driven by a content script | `app.contentScripts.register({ id, mount })` → `context.experimental_setThreadRowStatus(threadId, status)` |
| 4 | `thread-row-metadata` | Badge with the thread's runtime status on the metadata line under its title; also publishes visible thread ids to slot #3 | `app.slots.experimental_threadRowMetadata({ id, order, component })` |
| 5 | `thread-list` | Compact but clickable thread list replacing the sidebar list; badge shows the thread count | `app.slots.experimental_threadList({ id, title, description, component })` |
| 6 | `sidebar-footer` | Footer icon that opens the plugin's settings | `app.experimental_sidebarFooter.register({ kind: "action", id, label, icon, onActivate })` |
| 7 | `thread-header-title` | Keeps the real title visible and adds a badge in every open thread header | `app.slots.experimental_threadHeaderTitle({ id, component })` |
| 8 | `thread-header` | Small header button on an open thread | `app.slots.experimental_threadAction({ placement: "header", id, title, icon, group, item })` |
| 9 | `thread-actions` | Action in the thread menu and sidebar row quick actions (default placement is `menu`) | `app.slots.experimental_threadAction({ id, title, icon, group, item })` |
| 10 | `thread-header-row` | Full-width row between the header and the conversation | `app.slots.experimental_threadHeaderRow({ id, order, component })` |
| 11 | `thread-context-card` | Context row above the composer (expandable) and a row in the Info card | `app.slots.experimental_threadContextItem({ id, title, group, banner: { summary, details }, card: { row } })` |
| 12 | `thread-rail` | Badge in the rail beside the conversation (the additive rail, not the exclusive outline) | `app.slots.experimental_threadRail({ id, order, component })` |
| 13 | `timeline-renderers` | Renders the body of this plugin's timeline rows, including rows left by the #18 form | `app.slots.experimental_timelineRenderer({ kind: "slot-explorer/slot-13", component })` and `.../slot18form` |
| 14 | `message-directives` | Inline `::slot-badge` embed in an agent reply | `app.slots.messageDirective({ id: "slot-badge", component })` |
| 15 | `code-fence-renderers` | Badge above a fenced ```slotexplorer block; the original code block is rendered underneath | `app.slots.experimental_codeFenceRenderer({ id, languages: ["slotexplorer"], component })` |
| 16 | `message-actions` | Inline action on a chat message | `app.slots.messageAction({ id, title, icon, experimental_placement: "inline", experimental_item })` |
| 17 | `message-metadata` | Badge above a message | `app.slots.experimental_messageMetadata({ id, placement: "above", component })` |
| 18 | `pending-interaction` | In-thread question form with a Cancel button; opened by `bb slot-explorer probe-form <threadId>` | `app.slots.pendingInteraction({ id: "slot18form", component })` |
| 19 | `thread-info` | Row in the Info side panel of a thread | `app.slots.experimental_threadInfoRow({ id, group, component })` |
| 20 | `code-renderers` | Badge above code and diff views; always delegates to the host's `Original` renderer | `app.slots.experimental_sourceCodeRenderer({ id, title, component })` and `experimental_diffRenderer({ id, title, component })` |
| 21 | `browser-toolbar` | Badge beside a browser tab's address bar; shows whether chrome is compact | `app.slots.experimental_browserToolbarAction({ id, title, component })` |
| 22 | `thread-panel` | Fixed tab in the side panel next to the conversation | `app.slots.experimental_tab({ id, title, icon, context: { kind: "thread" }, availability: "fixed", component })` |
| 23 | `file-opener` | Viewer for `.slotexplorer` files; delegates to bb's file preview through `Original` | `app.slots.fileOpener({ id, title, extensions: ["slotexplorer"], component })` |
| 24 | `app-overlay` | Small floating session timer on every page, pointer-transparent | `app.slots.experimental_appOverlay({ id, component })` |
| 25 | `content-scripts` | Marks the app shell with a data attribute; no visible UI | `app.contentScripts.register({ id, mount })` |

Plus the settings surfaces:

- `app.slots.settingsSection({ id: "slot-explorer-settings", ... })` — the
  25 toggles and the two bulk buttons inside Settings → Installed plugins.
- `app.slots.navPanel({ path: "slot-explorer", ... })` — the same controls on
  their own page.

## Exclusive slots

Slots 1, 5, 7, 20 and 23 replace a surface for which bb shows one provider at
a time. Where the host supplies an `Original` component (code, diff, file
preview, timeline, code fence, bundled navigation) the plugin renders it so
the real content stays visible. Slots 5 and 7 provide minimal but usable
replacements. A user can always restore bb's own provider under
Settings → Appearance (`sidebar.threadListProvider`,
`sidebar.navigationProvider`, `threadHeader.titleProvider`, etc.).

## Resizable sidebar boundary

Content script #25 also registers `slot-25-nav-split`: a drag handle at the
bottom of the `sidebar-navigation` section. Dragging it sets an inline
`max-height` on bb's navigation scroller and persists the height in
`localStorage["bb.plugin.slot-explorer.nav-split-height.v1"]`. The handle is
removed when slot #1 is disabled.

## Verification

- `npm test` — `tests/slots.test.tsx` uses
  `loadPluginApp()` from `@get-bb/plugin-sdk/testing/app` and asserts a
  registration for each of the 25 surfaces, the settings section and the
  settings nav panel. No browser needed.
- `node scripts/verify-toggles.cjs` — clicks **Disable all**, then enables
  slots 1–25 one by one in a real bb window and fails on any new console or
  page error.
- `node scripts/verify-context.cjs` — opens the slot #18 form itself
  (`bb slot-explorer probe-form`), submits it, and checks the context-gated
  slots on a real thread: #8 in the header split menu, #9 in a thread menu,
  #13 from the submitted form row, #14/#15 from an agent reply containing
  `::slot-badge` and a ```slotexplorer fence, #16 on a message, #18 the form,
  #19 in the Info panel, #22 the side-panel tab and #23 the file viewer.
  It writes `verification/context.json` and fails on unexpected console errors.
- `bb slot-explorer probe-form <threadId>` — opens the slot #18 form in a real
  thread; submitting it leaves a slot #13 timeline row.

### Current results

- `verify-toggles.cjs`: 25/25 toggles enabled after **Disable all**, 0 failures,
  only the pre-existing host `experimental_ThreadActionsMenu` warning.
- `verify-context.cjs`: #8, #9, #13, #14, #15, #16, #18, #19, #22 and #23
  observed on the real thread. #21 `browser-toolbar` needs a BB-owned Browser
  tab (desktop-browser integration); it is not available in a headless
  session, so the script reports `no browser tab in this session` and the
  surface is covered by the registration test instead.
