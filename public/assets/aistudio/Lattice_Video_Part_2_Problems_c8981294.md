# Lattice — Video Part 2: Observed Problems & QA Notes

**Source:** `1000175454.mp4`  
**Covered segment:** 01:21.17–02:41.33 (second split video; timestamps below refer to the original video)  
**Device/context visible:** Android phone browser; portrait 1080 × 2408 recording.  
**Scope:** This report records visible behaviour and testable concerns. It does not claim to know the source-code root cause.

## 1. Findings

### P2-01 — Large unused-looking blank area below the spreadsheet grid
- **Approx. time:** 01:21–02:05 and again near 02:28–02:41
- **Observed:** In several views, the visible grid ends well above the sheet tabs and bottom controls, leaving a large pale/blank region.
- **Impact:** The screen appears under-used and the spreadsheet may feel disconnected from its navigation and controls.
- **Suggested investigation:** Check spreadsheet canvas/container height, flex growth, viewport calculations, bottom navigation reservation, zoom scaling and responsive breakpoints. Confirm whether the blank region is intentional workspace or unused layout space.
- **Status:** Strong visible layout concern; root cause unknown.

### P2-02 — Spreadsheet viewport does not visually fill the available vertical space
- **Approx. time:** 01:21–02:05 and 02:28–02:41
- **Observed:** The grid is confined to the upper portion of the screen while a large empty region remains before the sheet tabs and bottom bar.
- **Impact:** Less efficient use of a portrait mobile display; users may have to scroll or zoom more often.
- **Suggested investigation:** Recalculate the grid viewport from the actual available height whenever the formula panel, ribbon, browser viewport or keyboard changes.
- **Status:** Visible layout concern; confirm intended design.

### P2-03 — Formula editor and keyboard create a crowded working area
- **Approx. time:** Around 01:35–02:20
- **Observed:** The formula editor, reference chips, formatting toolbar, bottom actions and Android keyboard appear together in some frames.
- **Impact:** The sheet and formula input compete for limited space.
- **Suggested investigation:** Test compact editor mode, keyboard-aware panel sizing, scrolling of the editor content and ensuring the active input remains visible.
- **Status:** Usability concern observed; exact clipping is not consistently established.

### P2-04 — Reference-picking state needs a clear completion/cancellation path
- **Approx. time:** Around 01:35–02:20
- **Observed:** The interface presents reference-picking controls and `Done` actions while the formula is being edited.
- **Impact if unclear:** Users may accidentally commit an incomplete formula, cancel a reference change, or lose the intended editing context.
- **Suggested tests:** Complete selection, cancel selection, tap editor, close editor, press Android Back, and switch cells. Verify each action's effect on the formula and selection.
- **Status:** State-transition test requirement, not a confirmed failure.

### P2-05 — Merge/unmerge control and merged-range behaviour need data-integrity testing
- **Approx. time:** Around 02:25–02:35
- **Observed:** The user selects a range and interacts with a merge/unmerge control. The control's displayed state changes during the interaction.
- **Impact if faulty:** Merge operations can discard values or formatting if multiple non-empty cells are involved or if undo/redo is incorrect.
- **Suggested tests:** Merge empty cells; merge one populated cell with blanks; merge multiple populated cells; unmerge; undo/redo; test formulas and formatting. Confirm the application warns before destructive merges.
- **Status:** Interaction observed; data loss is **not** proven by this recording.

### P2-06 — Sheet navigation and bottom controls should remain usable after editing
- **Approx. time:** 02:25–02:41
- **Observed:** The sheet tabs and bottom controls remain visible beneath the large grid/blank region as the user moves between views.
- **Impact:** Their relationship to the active grid and viewport should remain clear and stable.
- **Suggested tests:** Switch sheets while editing, after merging, and with the keyboard open; verify the active sheet, selected cell and unfinished edit state.
- **Status:** Regression-test requirement.

## 2. Additional cross-cutting risks to test

These are not confirmed defects in the video, but they are directly relevant to the interactions shown:

- **Viewport recalculation:** Resize after opening/closing the keyboard, expanding/collapsing the editor, changing orientation, and showing/hiding the browser chrome.
- **Scroll coordination:** Confirm sheet scrolling does not accidentally drag the bottom sheet or a selection handle.
- **Selection persistence:** Confirm selected cell/range remains correct after sheet navigation and editor mode changes.
- **Merge semantics:** Confirm data, formulas, borders, alignment and number formats survive merge/unmerge as specified.
- **Undo/redo:** Confirm merge/unmerge and formula edits are recorded as expected and do not restore stale selections.
- **Accessibility:** Check touch-target size, focus order, labels, contrast and screen-reader names for controls.

## 3. What this segment does not prove

- It does not prove that merge/unmerge loses data.
- It does not prove undo/redo is broken.
- It does not prove the blank region is caused by CSS, flexbox, or a viewport bug; those are investigation hypotheses.
- It does not prove sheet switching loses unfinished edits.
- It does not expose source code, console errors, network failures, or internal state transitions.
