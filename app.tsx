// bb-plugin-slot-explorer — one compact badge in each of the 25 app-window
// surfaces described by bb's Plugin Guide, plus a settings page that toggles
// them individually. All state lives in localStorage and updates live.
import { useEffect, useState, useSyncExternalStore, type ComponentType } from "react";
import {
  definePluginApp,
  experimental_useSidebarThreads,
  experimental_useThread,
  useBbNavigate,
  type ExperimentalCodeFenceRendererProps,
  type ExperimentalMessageMetadataProps,
  type ExperimentalPluginBrowserToolbarActionProps,
  type ExperimentalSidebarNavigationProps,
  type ExperimentalThreadTabProps,
  type ExperimentalThreadContextSegmentProps,
  type ExperimentalThreadHeaderRowProps,
  type ExperimentalThreadRailProps,
  type ExperimentalThreadRowMetadataProps,
  type PluginContentScriptContext,
  type PluginDiffRendererProps,
  type PluginFileOpenerProps,
  type PluginMessageDirectiveProps,
  type PluginNavPanelProps,
  type PluginPendingInteractionProps,
  type PluginSettingsSectionProps,
  type PluginSourceCodeRendererProps,
  type PluginTimelineRendererProps,
} from "@get-bb/plugin-sdk/app";
import {
  SLOTS,
  enabledState,
  isEnabled,
  sessionSeconds,
  setAllEnabled,
  setEnabled,
  subscribeEnabled,
  subscribeSnapshot,
  subscribeVisibleThreads,
  trackVisibleThread,
  visibleThreadIds,
} from "./slots";

const EMPTY_MAP: Readonly<Record<string, boolean>> = Object.freeze({});

function useSlotEnabled(id: string): boolean {
  return useSyncExternalStore(
    subscribeSnapshot,
    () => isEnabled(id),
    () => true,
  );
}

function useEnabledMap(): Readonly<Record<string, boolean>> {
  return useSyncExternalStore(subscribeSnapshot, enabledState, () => EMPTY_MAP);
}

function useSessionSeconds(): number {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return sessionSeconds();
}

function formatClock(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

type SlotBadgeProps = {
  n: number;
  id: string;
  hint?: string;
  inline?: boolean;
  title?: string;
};

/** The uniform, non-intrusive badge drawn by every surface. */
function SlotBadge({ n, id, hint, inline, title }: SlotBadgeProps) {
  const on = useSlotEnabled(id);
  if (!on) return null;
  const label = `Slot #${n} · ${id}${hint ? ` · ${hint}` : ""}`;
  return (
    <span
      data-slot-explorer={n}
      title={title ?? label}
      className={[
        "inline-flex max-w-full items-center gap-1 rounded border border-border/60 bg-secondary/60 px-1.5 py-px align-middle font-mono text-[10px] leading-4 text-muted-foreground",
        inline ? "whitespace-nowrap" : "whitespace-nowrap",
      ].join(" ")}
    >
      <span className="font-semibold text-foreground/80">#{n}</span>
      <span className="truncate">{id}</span>
      {hint ? <span className="opacity-70">· {hint}</span> : null}
    </span>
  );
}

/* 1 — Sidebar navigation. Delegate to bb's bundled navigation so the plugin
   never removes the user's real navigation. */
function NavigationSlot({ experimental_Original: Original }: ExperimentalSidebarNavigationProps) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-2 py-1"><SlotBadge n={1} id="sidebar-navigation" hint="nav provider" /></div>
      <div className="min-h-0 flex-1"><Original /></div>
    </div>
  );
}

/* 25 — A draggable boundary between sidebar navigation and the dialog list.
   bb fixes the navigation scroller at 70svh, so the dialogs get the leftovers;
   this content script lets the user move that line and remembers the height. */
const NAV_SPLIT_KEY = "bb.plugin.slot-explorer.nav-split-height.v1";
const NAV_SPLIT_MIN = 96;

function NavSplitScript(context: PluginContentScriptContext) {
  let handle: HTMLDivElement | null = null;
  let drag: { y: number; height: number } | null = null;
  let queued = false;

  const storedHeight = (): number | null => {
    try {
      const raw = window.localStorage.getItem(NAV_SPLIT_KEY);
      const value = raw === null ? NaN : Number(raw);
      return Number.isFinite(value) && value >= NAV_SPLIT_MIN ? value : null;
    } catch {
      return null;
    }
  };

  const findScroller = (): HTMLElement | null => {
    const nav = document.querySelector("nav");
    if (nav === null) return null;
    return Array.from(nav.querySelectorAll("div")).find((element) =>
      (element.getAttribute("class") ?? "").includes("max-h-[max(4rem"),
    ) ?? null;
  };

  const removeHandle = () => {
    handle?.remove();
    handle = null;
  };

  const setHeight = (target: HTMLElement, height: number) => {
    const limit = Math.max(NAV_SPLIT_MIN, Math.round(window.innerHeight - 160));
    target.style.maxHeight = `${Math.max(NAV_SPLIT_MIN, Math.min(height, limit))}px`;
  };

  const sync = () => {
    if (!isEnabled("sidebar-navigation")) {
      removeHandle();
      return;
    }
    const scroller = findScroller();
    if (scroller === null) {
      removeHandle();
      return;
    }
    const height = storedHeight();
    if (height !== null) setHeight(scroller, height);

    const host = scroller.closest("nav") ?? scroller.parentElement ?? scroller;
    if (handle !== null && handle.parentElement !== host) removeHandle();
    if (handle !== null) return;

    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    const divider = document.createElement("div");
    divider.dataset.slotExplorerSplit = "nav-threads";
    divider.title = "Drag to resize the navigation / dialogs boundary";
    Object.assign(divider.style, {
      position: "absolute",
      left: "0",
      right: "0",
      bottom: "-4px",
      height: "8px",
      zIndex: "30",
      cursor: "row-resize",
      touchAction: "none",
      background: "var(--sidebar-border)",
    });
    divider.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      drag = { y: event.clientY, height: scroller.getBoundingClientRect().height };
      divider.setPointerCapture(event.pointerId);
      divider.style.background = "var(--sidebar-ring)";
    });
    divider.addEventListener("pointermove", (event) => {
      if (drag !== null) setHeight(scroller, drag.height + event.clientY - drag.y);
    });
    const end = () => {
      if (drag === null) return;
      drag = null;
      divider.style.background = "var(--sidebar-border)";
      try {
        window.localStorage.setItem(
          NAV_SPLIT_KEY,
          String(Math.round(scroller.getBoundingClientRect().height)),
        );
      } catch {
        /* private mode: keep the in-memory height */
      }
    };
    divider.addEventListener("pointerup", end);
    divider.addEventListener("pointercancel", end);
    host.appendChild(divider);
    handle = divider;
  };

  sync();
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      sync();
    });
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  const unsubscribe = subscribeEnabled(sync);
  const cleanup = () => {
    observer.disconnect();
    unsubscribe();
    removeHandle();
  };
  context.signal.addEventListener("abort", cleanup, { once: true });
  return cleanup;
}

/* 3 — Thread row status is set only from a content script. The metadata slot
   below publishes which threads are on screen. */
function RowStatusScript(context: PluginContentScriptContext) {
  const setStatus = context.experimental_setThreadRowStatus;
  if (setStatus === undefined) return;
  const applied = new Set<string>();
  const apply = () => {
    for (const threadId of [...applied]) {
      if (!visibleThreadIds().includes(threadId) || !isEnabled("thread-row-status")) {
        setStatus(threadId, null);
        applied.delete(threadId);
      }
    }
    if (!isEnabled("thread-row-status")) return;
    for (const threadId of visibleThreadIds()) {
      setStatus(threadId, { icon: "Star", label: "Slot #3 · thread row status", tone: "default" });
      applied.add(threadId);
    }
  };
  apply();
  const unsubscribeThreads = subscribeVisibleThreads(apply);
  const unsubscribeEnabled = subscribeEnabled(apply);
  const onAbort = () => {
    unsubscribeThreads();
    unsubscribeEnabled();
    for (const threadId of applied) setStatus(threadId, null);
    applied.clear();
  };
  context.signal.addEventListener("abort", onAbort, { once: true });
  return () => onAbort();
}

function MetadataBadge({ thread }: ExperimentalThreadRowMetadataProps) {
  useEffect(() => trackVisibleThread(thread.id), [thread.id]);
  return <SlotBadge n={4} id="thread-row-metadata" hint={thread.runtimeStatus} inline />;
}

/* 5 — A compact but usable replacement: it keeps opening threads, so the
   explorer never locks the user out of their work. */
function ThreadListSlot() {
  const on = useSlotEnabled("thread-list");
  const { threads, status } = experimental_useSidebarThreads({ limit: 200 });
  const navigate = useBbNavigate();
  return (
    <div className="flex h-full min-h-0 flex-col">
      {on ? (
        <div className="px-2 py-1">
          <SlotBadge n={5} id="thread-list" hint={`${threads.length} threads`} />
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {status === "loading" ? (
          <p className="px-2 py-1 text-xs text-muted-foreground">Loading threads…</p>
        ) : null}
        {threads.map((thread) => (
          <a
            key={thread.id}
            href={thread.href}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              navigate.toThread(thread.id);
            }}
            className="block truncate rounded px-2 py-1 text-sm text-foreground hover:bg-secondary"
            title={thread.displayTitle}
          >
            {thread.displayTitle}
          </a>
        ))}
      </div>
    </div>
  );
}

/* 7 — Keep the real title visible next to the badge. */
function HeaderTitleSlot({ threadId }: ExperimentalThreadHeaderRowProps) {
  const state = experimental_useThread(threadId);
  const thread = state.thread as unknown as {
    title?: string | null;
    titleFallback?: string | null;
  } | null;
  const title = thread?.title ?? thread?.titleFallback ?? threadId.slice(0, 8);
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1">
      <span className="truncate">{title}</span>
      <SlotBadge n={7} id="thread-header-title" inline />
    </span>
  );
}

function HeaderRowBadge() {
  return <SlotBadge n={10} id="thread-header-row" hint="bottom row" />;
}

function ContextSummary(props: ExperimentalThreadContextSegmentProps) {
  return (
    <button
      type="button"
      ref={props.toggleRef}
      onClick={props.onToggle}
      aria-expanded={props.isExpanded}
      className="rounded border border-border/60 bg-secondary/60 px-1.5 py-0.5"
    >
      <SlotBadge n={11} id="thread-context-card" hint="context" inline />
    </button>
  );
}

function ContextDetails(props: ExperimentalThreadContextSegmentProps) {
  if (!props.isExpanded) return null;
  return (
    <div className="rounded border border-border/60 bg-secondary/40 px-2 py-1 text-xs text-muted-foreground">
      Slot #11 renders in the context row and in the Info card.
    </div>
  );
}

function ContextCardRow() {
  return <SlotBadge n={11} id="thread-context-card" hint="Info card" inline />;
}

function RailBadge({ visible }: ExperimentalThreadRailProps) {
  if (!visible) return null;
  return <SlotBadge n={12} id="thread-rail" hint="rail" inline />;
}

function TimelineBadge({ Original }: PluginTimelineRendererProps) {
  return (
    <div className="flex flex-col gap-1">
      <SlotBadge n={13} id="timeline-renderers" hint="timeline row" inline />
      <Original />
    </div>
  );
}

function DirectiveBadge({ source }: PluginMessageDirectiveProps) {
  return (
    <SlotBadge
      n={14}
      id="message-directives"
      hint="embed"
      inline
      title={`Slot #14 · message-directives · ${source}`}
    />
  );
}

function CodeFenceBadge({ Original, status }: ExperimentalCodeFenceRendererProps) {
  return (
    <div className="my-1 flex flex-col gap-1 not-prose">
      <SlotBadge n={15} id="code-fence-renderers" hint={status} inline />
      <Original />
    </div>
  );
}

function MessageMetaBadge() {
  return <SlotBadge n={17} id="message-metadata" hint="above" inline />;
}

function PendingForm({ submit, cancel }: PluginPendingInteractionProps) {
  const [answer, setAnswer] = useState("slot-18-answer");
  return (
    <div className="space-y-2 p-2">
      <SlotBadge n={18} id="pending-interaction" hint="form" inline />
      <input
        aria-label="Slot #18 answer"
        value={answer}
        onChange={(event) => setAnswer(event.target.value)}
        className="w-full rounded border border-border bg-background px-2 py-1 text-sm text-foreground"
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void submit(answer)}
          className="rounded bg-primary px-2 py-0.5 text-xs text-primary-foreground hover:opacity-90"
        >
          Submit
        </button>
        <button
          type="button"
          onClick={() => void cancel()}
          className="rounded border border-border px-2 py-0.5 text-xs text-muted-foreground hover:bg-secondary"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function InfoRowBadge() {
  return <SlotBadge n={19} id="thread-info" hint="Info row" inline />;
}

function SourceRenderer({ Original }: PluginSourceCodeRendererProps) {
  return (
    <div className="flex flex-col gap-1">
      <SlotBadge n={20} id="code-renderers" hint="source" inline />
      <Original />
    </div>
  );
}

function DiffRenderer({ Original }: PluginDiffRendererProps) {
  return (
    <div className="flex flex-col gap-1">
      <SlotBadge n={20} id="code-renderers" hint="diff" inline />
      <Original />
    </div>
  );
}

function BrowserToolbarBadge({ isCompactViewport }: ExperimentalPluginBrowserToolbarActionProps) {
  return (
    <SlotBadge
      n={21}
      id="browser-toolbar"
      hint={isCompactViewport ? "compact" : "toolbar"}
      inline
    />
  );
}

function ThreadTabBadge({ environment }: ExperimentalThreadTabProps) {
  const navigate = useBbNavigate();
  return (
    <div className="space-y-2 p-3 text-sm">
      <SlotBadge n={22} id="thread-panel" hint="side-panel tab" />
      {environment === null ? null : (
        <button
          type="button"
          onClick={() =>
            navigate.experimental_openFilePreview({
              target: {
                kind: "workspace",
                environmentId: environment.id,
                path: "probe.slotexplorer",
              },
              location: null,
              opener: "slot-23-opener",
            })
          }
          className="rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-secondary"
        >
          Open probe.slotexplorer (slot #23)
        </button>
      )}
    </div>
  );
}

function FileViewerBadge({ Original }: PluginFileOpenerProps) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-2 py-1"><SlotBadge n={23} id="file-opener" hint="viewer" /></div>
      <div className="min-h-0 flex-1"><Original /></div>
    </div>
  );
}

function OverlayBadge() {
  const seconds = useSessionSeconds();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-40">
      <SlotBadge n={24} id="app-overlay" hint={`session ${formatClock(seconds)}`} />
    </div>
  );
}

/* 25 — A content script with no UI: it marks the app shell so the slot is
   observably present without decorating or intercepting anything. */
function ShellScript(context: PluginContentScriptContext) {
  const marker = "slotExplorerAppScript";
  const root = document.documentElement as HTMLElement & { dataset: DOMStringMap };
  root.dataset[marker] = "25";
  return () => {
    delete root.dataset[marker];
  };
}

function Toggle({ slot }: { slot: (typeof SLOTS)[number] }) {
  const on = useSlotEnabled(slot.id);
  return (
    <li className="flex items-start gap-3 border-b border-border/60 py-2 last:border-b-0">
      <input
        id={`slot-toggle-${slot.n}`}
        type="checkbox"
        checked={on}
        onChange={(event) => setEnabled(slot.id, event.target.checked)}
        className="mt-1 size-4 shrink-0 accent-primary"
        aria-label={`Toggle slot ${slot.n}: ${slot.title}`}
      />
      <label htmlFor={`slot-toggle-${slot.n}`} className="min-w-0 flex-1 cursor-pointer">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-foreground">#{slot.n}</span>
          <span className="text-sm font-medium text-foreground">{slot.title}</span>
          <span className="rounded bg-secondary px-1 py-px font-mono text-[10px] text-muted-foreground">
            {slot.id}
          </span>
          {slot.exclusive ? (
            <span className="rounded bg-secondary px-1 py-px text-[10px] text-muted-foreground">exclusive</span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{slot.place}</span>
        <code className="mt-0.5 block break-all text-[10px] text-muted-foreground/80">{slot.api}</code>
      </label>
    </li>
  );
}

function SlotsControls() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setAllEnabled(true)}
        className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90"
      >
        Enable all 25
      </button>
      <button
        type="button"
        onClick={() => setAllEnabled(false)}
        className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-secondary"
      >
        Disable all
      </button>
    </div>
  );
}

function SlotsSettingsBody() {
  const map = useEnabledMap();
  const active = SLOTS.filter((slot) => map[slot.id] !== false).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-foreground">Main-window slot explorer</h2>
          <p className="text-sm text-muted-foreground">
            {active} of 25 slots enabled. Changes take effect immediately and are saved locally.
          </p>
        </div>
        <SlotsControls />
      </div>
      <ul className="rounded-lg border border-border bg-card px-3">
        {SLOTS.map((slot) => <Toggle key={slot.id} slot={slot} />)}
      </ul>
      <p className="text-xs text-muted-foreground">
        Exclusive slots (#1, #5, #7, #20, #23) delegate to bb&rsquo;s own renderer where one is
        supplied; their provider can still be changed under Settings → Appearance.
      </p>
      <p className="text-xs text-muted-foreground">
        Drag the line under the sidebar navigation to resize the dialogs list; the height is
        saved locally.
      </p>
    </div>
  );
}

function SlotsPage(_props: PluginNavPanelProps) {
  return (
    <div className="h-full min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto box-border w-full max-w-4xl px-4 pb-6 pt-4 md:px-6">
        <SlotsSettingsBody />
      </div>
    </div>
  );
}

function SlotsSettingsSection(_props: PluginSettingsSectionProps) {
  return <SlotsSettingsBody />;
}

const NoopRun = () => undefined;

export default definePluginApp((app) => {
  app.slots.experimental_sidebarNavigation({
    id: "slot-1-navigation",
    title: "#1 Sidebar navigation",
    description: "Slot Explorer badge beside bb's bundled navigation.",
    component: NavigationSlot,
  });

  app.slots.navPanel({
    id: "slot-explorer",
    title: "Slot Explorer",
    icon: "Star",
    path: "slot-explorer",
    component: SlotsPage,
  });

  app.contentScripts.register({ id: "slot-3-row-status", mount: RowStatusScript });
  app.contentScripts.register({ id: "slot-25-nav-split", mount: NavSplitScript });

  app.slots.experimental_threadRowMetadata({
    id: "slot-4-metadata",
    order: -100,
    component: MetadataBadge,
  });

  app.slots.experimental_threadList({
    id: "slot-5-thread-list",
    title: "#5 Thread list",
    description: "Compact list that keeps threads openable.",
    component: ThreadListSlot,
  });

  app.experimental_sidebarFooter.register({
    kind: "action",
    id: "slot-6-footer",
    label: "Slot Explorer · open settings",
    icon: "Star",
    onActivate: (ctx) => ctx.openPluginDetails(),
  });

  app.slots.experimental_threadHeaderTitle({ id: "slot-7-title", component: HeaderTitleSlot });

  app.slots.experimental_threadAction({
    id: "slot-8-header-button",
    title: "#8 Header button",
    icon: "Star",
    group: "zz-slot-explorer",
    order: 1,
    placement: "header",
    item: () => ({ label: "#8", icon: "Star", run: NoopRun }),
  });

  app.slots.experimental_threadAction({
    id: "slot-9-menu-action",
    title: "#9 Thread menu action",
    icon: "Star",
    group: "zz-slot-explorer",
    order: 2,
    item: () => ({ label: "#9 Thread menu", icon: "Star", run: NoopRun }),
  });

  app.slots.experimental_threadHeaderRow({
    id: "slot-10-header-row",
    order: 999,
    component: HeaderRowBadge,
  });

  app.slots.experimental_threadContextItem({
    id: "slot-11-context",
    title: "#11 Thread context card",
    group: "zz-slot-explorer",
    banner: { summary: ContextSummary, details: ContextDetails },
    card: { row: ContextCardRow },
  });

  app.slots.experimental_threadRail({
    id: "slot-12-rail",
    order: 999,
    component: RailBadge,
  });

  app.slots.experimental_timelineRenderer({
    kind: "slot-explorer/slot-13",
    component: TimelineBadge,
  });

  // The #18 probe form leaves a row of this kind once it is submitted.
  app.slots.experimental_timelineRenderer({
    kind: "slot-explorer/slot18form",
    component: TimelineBadge,
  });

  app.slots.messageDirective({ id: "slot-badge", component: DirectiveBadge });

  app.slots.experimental_codeFenceRenderer({
    id: "slot-15-fence",
    languages: ["slotexplorer"],
    component: CodeFenceBadge,
  });

  app.slots.messageAction({
    id: "slot-16-message-action",
    title: "#16 Message action",
    icon: "Star",
    experimental_placement: "inline",
    experimental_group: "zz-slot-explorer",
    experimental_item: () => ({ label: "#16 Message", icon: "Star", run: NoopRun }),
  });

  app.slots.experimental_messageMetadata({
    id: "slot-17-metadata",
    placement: "above",
    component: MessageMetaBadge as ComponentType<ExperimentalMessageMetadataProps>,
  });

  app.slots.pendingInteraction({ id: "slot18form", component: PendingForm });

  app.slots.experimental_threadInfoRow({
    id: "slot-19-info",
    group: "zz-slot-explorer",
    component: InfoRowBadge,
  });

  app.slots.experimental_sourceCodeRenderer({
    id: "slot-20-source",
    title: "#20 Source renderer",
    component: SourceRenderer,
  });

  app.slots.experimental_diffRenderer({
    id: "slot-20-diff",
    title: "#20 Diff renderer",
    component: DiffRenderer,
  });

  app.slots.experimental_browserToolbarAction({
    id: "slot-21-browser",
    title: "#21 Browser toolbar",
    component: BrowserToolbarBadge,
  });

  app.slots.experimental_tab({
    id: "slot-22-tab",
    title: "#22 Slot tab",
    icon: "Star",
    context: { kind: "thread" },
    availability: "fixed",
    component: ThreadTabBadge,
  });

  app.slots.fileOpener({
    id: "slot-23-opener",
    title: "#23 Slot viewer",
    extensions: ["slotexplorer"],
    component: FileViewerBadge,
  });

  app.slots.experimental_appOverlay({ id: "slot-24-overlay", component: OverlayBadge });

  app.contentScripts.register({ id: "slot-25-script", mount: ShellScript });

  app.slots.settingsSection({
    id: "slot-explorer-settings",
    title: "Slot Explorer",
    description: "Turn each of the 25 main-window slots on or off.",
    component: SlotsSettingsSection,
  });
});
