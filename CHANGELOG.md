# Changelog

## Unreleased

### Added
- Drag pane captions to swap positions in the Panopticon grid. A native 360×240 floating preview shows the live source terminal over the drop target; the source caption shows **Moving** and the target caption shows **Swap**. Drop anywhere inside another pane to swap, or outside the tiles to cancel. The order is remembered locally and the originally focused terminal is restored on release.

### Fixed
- Snap the drag preview between panes instead of reopening its terminal on every pointer movement. Moving within a pane or grazing its edge no longer makes the terminal flash blank.
- Keep drag handling and preview cleanup in the toolbar's runtime, so captions no longer open competing previews and retiring a preview cannot cancel the swap. Cancel a drag when the pointer returns without the held button.

## 0.6.0 — 2026-11-29

### Changed
- Lone-pane grid captions now shorten titles with a separator to their first segment, while spaces with multiple panes keep the full title for disambiguation.
- The installer defaults to `v0.6.0`.

### Fixed
- Clicking a terminal tile in the Panopticon grid now updates the active selection and Back leaves to that tile's original pane or helper.

## 0.5.0 — 2026-11-22

### Added
- Grid titles show each terminal's harness icon, including helpers, using the same size and theme-aware rendering as regular pane headers.

### Changed
- Grid captions follow the default view's naming rules: custom tab names stay, while unnamed or program-named agents use cleaned-up live session titles, falling back to the program name. Title changes never move tiles.
- The installer defaults to `v0.5.0`.

## 0.4.1 — 2026-11-22

### Fixed
- Grid navigation remembers the selected agent and restores the matching pane or helper when leaving the grid.
- Opening the grid selects the active regular-layout agent, with the remembered tile as fallback.
- Lateral navigation falls back to the nearest occupied tile in an adjacent row.
- The installer defaults to `v0.4.1`.

## 0.4.0 — 2026-11-22

### Added
- The grid now marks the currently focused terminal with a highlighted caption, accent dot and native tile focus border.
- The installer defaults to `v0.4.0`.

## 0.3.0 — 2026-11-22

### Added
- Grid navigation with `Alt+Left/Right/Up/Down` and `Alt+H/J/K/L`.
- Existing Alt-arrow/HJKL bindings are temporarily redirected while the grid is open and restored on leave.

### Changed
- The grid toolbar is now focusable and owns the temporary navigation bindings.
- The installer defaults to `v0.3.0`.

## 0.2.0 — 2026-11-21

### Added
- Bentham-inspired icon and wordmark, with light/dark and monochrome SVGs, PNG logos, an app/avatar icon, and small-size favicons.
- A theme-aware native mark in the toolbar and empty state, without adding artwork or font dependencies to the installed mod.
- A pinned Nix development environment, direnv integration, reproducible branding exports, and CI using Herdr's own checker.

### Changed
- Captions lead with the existing tab name; workspace and tool are secondary. Unnamed tabs read “Tab 1,” helpers are identified, and addresses stay in tooltips except where identical labels need a visible ID.
- The installer now defaults to `v0.2.0`.

The installation still consists of two mod files plus an ownership marker. Session selection, grid geometry, status colors, navigation, and keyboard shortcuts are unchanged. The installer still leaves keys and runtime layouts alone.

## 0.1.0 — 2026-11-21

- Initial global grid of live agent terminals across all Herdr spaces, with direct input, caption navigation, and return to the previous layout.
