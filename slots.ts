// Shared slot catalogue, persistence and small helpers for bb-plugin-slot-explorer.
// The 25 entries mirror `app-shell.surfaces` in the bundled Plugin Guide, in
// exactly the same order: the guide numbers a surface as its 1-based index in
// that array.

export type SlotDef = {
  id: string;
  n: number;
  title: string;
  place: string;
  api: string;
  exclusive?: boolean;
};

export const SLOTS: readonly SlotDef[] = [
  { id: "sidebar-navigation", n: 1, title: "Sidebar navigation", place: "Sidebar rail / rows above the thread list", api: "app.slots.experimental_sidebarNavigation", exclusive: true },
  { id: "nav-panel", n: 2, title: "Full-page panels", place: "Sidebar destination opening a whole page", api: "app.slots.navPanel" },
  { id: "thread-row-status", n: 3, title: "Thread row status", place: "Small status glyph on a thread row", api: "app.contentScripts.register + experimental_setThreadRowStatus" },
  { id: "thread-row-metadata", n: 4, title: "Thread row metadata", place: "Metadata line below a thread title", api: "app.slots.experimental_threadRowMetadata" },
  { id: "thread-list", n: 5, title: "The thread list", place: "Replaces the sidebar's thread list", api: "app.slots.experimental_threadList", exclusive: true },
  { id: "sidebar-footer", n: 6, title: "Sidebar footer items", place: "Icon at the bottom of the sidebar", api: "app.experimental_sidebarFooter.register" },
  { id: "thread-header-title", n: 7, title: "Thread header title", place: "Title text in an open thread's header", api: "app.slots.experimental_threadHeaderTitle", exclusive: true },
  { id: "thread-header", n: 8, title: "Thread header buttons", place: "Button in an open thread's header", api: "app.slots.experimental_threadAction (placement: header)" },
  { id: "thread-actions", n: 9, title: "Thread menu actions", place: "Thread menu and row quick actions", api: "app.slots.experimental_threadAction (placement: menu)" },
  { id: "thread-header-row", n: 10, title: "Rows under the thread header", place: "Full-width row above the conversation", api: "app.slots.experimental_threadHeaderRow" },
  { id: "thread-context-card", n: 11, title: "Thread context card", place: "Context row above composer and Info card", api: "app.slots.experimental_threadContextItem" },
  { id: "thread-rail", n: 12, title: "Thread outline and rail", place: "Rail beside the conversation", api: "app.slots.experimental_threadRail" },
  { id: "timeline-renderers", n: 13, title: "Timeline entry content", place: "Body of this plugin's timeline rows", api: "app.slots.experimental_timelineRenderer" },
  { id: "message-directives", n: 14, title: "Rich message embeds", place: "Inline `::name` embed in an agent reply", api: "app.slots.messageDirective" },
  { id: "code-fence-renderers", n: 15, title: "Inline code-block renderers", place: "Fenced code block in an agent reply", api: "app.slots.experimental_codeFenceRenderer" },
  { id: "message-actions", n: 16, title: "Message actions", place: "Action on a chat message", api: "app.slots.messageAction" },
  { id: "message-metadata", n: 17, title: "Message metadata", place: "Above a message / in its hover row", api: "app.slots.experimental_messageMetadata" },
  { id: "pending-interaction", n: 18, title: "In-thread forms", place: "Question form replacing the prompt box", api: "app.slots.pendingInteraction" },
  { id: "thread-info", n: 19, title: "Thread Info rows", place: "Details block of the Info side panel", api: "app.slots.experimental_threadInfoRow" },
  { id: "code-renderers", n: 20, title: "Code & diff renderers", place: "Code and diff views everywhere in bb", api: "app.slots.experimental_sourceCodeRenderer + experimental_diffRenderer", exclusive: true },
  { id: "browser-toolbar", n: 21, title: "Browser toolbar controls", place: "Toolbar of a browser tab", api: "app.slots.experimental_browserToolbarAction" },
  { id: "thread-panel", n: 22, title: "Thread side-panel tabs", place: "Tab next to the conversation", api: "app.slots.experimental_tab" },
  { id: "file-opener", n: 23, title: "File viewers & editors", place: "File tab's viewer / Open with menu", api: "app.slots.fileOpener", exclusive: true },
  { id: "app-overlay", n: 24, title: "App-wide overlays", place: "Floating widget on every bb page", api: "app.slots.experimental_appOverlay" },
  { id: "content-scripts", n: 25, title: "App-wide scripts", place: "Every bb window, no UI of its own", api: "app.contentScripts.register" },
];

const STORAGE_KEY = "bb.plugin.slot-explorer.enabled.v1";
const CHANGE_EVENT = "bb-slot-explorer:enabled-changed";
const EMPTY: Readonly<Record<string, boolean>> = Object.freeze({});

let cache: Readonly<Record<string, boolean>> | null = null;

function read(): Readonly<Record<string, boolean>> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return EMPTY;
    const result: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "boolean") result[key] = value;
    }
    return Object.freeze(result);
  } catch {
    return EMPTY;
  }
}

export function enabledState(): Readonly<Record<string, boolean>> {
  if (cache === null) cache = read();
  return cache;
}

export function isEnabled(id: string): boolean {
  return enabledState()[id] !== false;
}

function commit(next: Readonly<Record<string, boolean>>) {
  cache = Object.freeze(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Storage can be unavailable (private mode); the in-memory value still applies.
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function setEnabled(id: string, on: boolean) {
  commit({ ...enabledState(), [id]: on });
}

export function setAllEnabled(on: boolean) {
  const next: Record<string, boolean> = {};
  for (const slot of SLOTS) next[slot.id] = on;
  commit(next);
}

export function subscribeEnabled(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function subscribeSnapshot(listener: () => void): () => void {
  return subscribeEnabled(listener);
}

const SESSION_START = Date.now();

export function sessionSeconds(): number {
  return Math.floor((Date.now() - SESSION_START) / 1000);
}

// Thread ids currently rendered in the sidebar. The metadata slot (#4) keeps
// this live; the content script (#3) mirrors each one into a row status.
const visible = new Set<string>();
const visibleListeners = new Set<() => void>();

export function trackVisibleThread(threadId: string): () => void {
  visible.add(threadId);
  for (const listener of visibleListeners) listener();
  return () => {
    visible.delete(threadId);
    for (const listener of visibleListeners) listener();
  };
}

export function visibleThreadIds(): string[] {
  return [...visible];
}

export function subscribeVisibleThreads(listener: () => void): () => void {
  visibleListeners.add(listener);
  return () => visibleListeners.delete(listener);
}
