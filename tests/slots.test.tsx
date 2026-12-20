import { describe, expect, it } from "vitest";
import { loadPluginApp } from "@get-bb/plugin-sdk/testing/app";
import { SLOTS } from "../slots";

const loadApp = () => loadPluginApp(() => import("../app"), { hasServers: true });

describe("Slot Explorer catalogue", () => {
  it("lists the 25 app-window slots in the Plugin Guide order", () => {
    expect(SLOTS).toHaveLength(25);
    expect(SLOTS.map((slot) => slot.n)).toEqual(
      Array.from({ length: 25 }, (_, index) => index + 1),
    );
    expect(new Set(SLOTS.map((slot) => slot.id)).size).toBe(25);
  });
});

describe("Slot Explorer registrations", () => {
  it("registers a renderer for each of the 25 surfaces", async () => {
    const app = await loadApp();

    const registered: Record<number, boolean> = {
      1: app.experimentalSidebarNavigations.length > 0,
      2: app.navPanels.length > 0,
      3: app.contentScripts.some((script) => script.id === "slot-3-row-status"),
      4: app.threadRowMetadata.length > 0,
      5: app.threadLists.length > 0,
      6: app.experimentalSidebarFooterItems.length > 0,
      7: app.threadHeaderTitles.length > 0,
      8: app.threadActions.some((action) => action.placement === "header"),
      9: app.threadActions.some((action) => action.placement !== "header"),
      10: app.threadHeaderRows.length > 0,
      11: app.threadContextItems.length > 0,
      12: app.threadRails.length > 0,
      13: app.timelineRenderers.some((renderer) => renderer.kind === "slot-explorer/slot-13"),
      14: app.messageDirectives.length > 0,
      15: app.codeFenceRenderers.length > 0,
      16: app.messageActions.length > 0,
      17: app.messageMetadata.length > 0,
      18: app.pendingInteractions.length > 0,
      19: app.threadInfoRows.length > 0,
      20: app.sourceCodeRenderers.length > 0 && app.diffRenderers.length > 0,
      21: app.browserToolbarActions.length > 0,
      22: app.tabs.length > 0,
      23: app.fileOpeners.length > 0,
      24: app.appOverlays.length > 0,
      25: app.contentScripts.some((script) => script.id === "slot-25-script"),
    };

    for (const slot of SLOTS) {
      expect(registered[slot.n], `slot #${slot.n} (${slot.id}) is registered`).toBe(true);
    }
  });

  it("mounts the draggable navigation / dialogs divider", async () => {
    const app = await loadApp();
    expect(app.contentScripts.some((script) => script.id === "slot-25-nav-split")).toBe(true);
  });

  it("registers a settings section and a full-page settings panel", async () => {
    const app = await loadApp();
    expect(app.settingsSections.some((section) => section.id === "slot-explorer-settings")).toBe(true);
    expect(app.navPanels.some((panel) => panel.path === "slot-explorer")).toBe(true);
  });

  it("leaves the thread list, navigation and renderers delegable", async () => {
    const app = await loadApp();
    expect(app.threadLists[0]?.title).toContain("#5");
    expect(app.experimentalSidebarNavigations[0]?.title).toContain("#1");
    expect(app.sourceCodeRenderers[0]?.title).toContain("#20");
    expect(app.diffRenderers[0]?.title).toContain("#20");
  });
});
