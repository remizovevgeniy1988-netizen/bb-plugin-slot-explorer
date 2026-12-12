# Slot Explorer

Compact badges in all 25 main-window UI slots from bb's Plugin Guide, each
individually switchable from the plugin's settings page.

- Covers `app-shell.surfaces` 1–25 in the guide's exact order.
- Badge shows `[#N] slot-id` plus a short live indicator.
- Settings: 25 toggles, "Enable all 25" / "Disable all", persisted in localStorage.
- Exclusive slots delegate to bb's `Original` renderer where available; #5 and
  #7 keep a minimal but usable replacement.
