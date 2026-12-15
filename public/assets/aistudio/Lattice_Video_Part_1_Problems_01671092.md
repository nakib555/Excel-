# Lattice — Video Part 1: Observed Problems & QA Notes

**Source:** `1000175454.mp4`  
**Covered segment:** 00:00–01:21.17 (first split video)  
**Device/context visible:** Android phone browser; portrait 1080 × 2408 recording.  
**Scope:** This report records visible behaviour and testable concerns. It does not claim to know the source-code root cause.

## 1. Findings

### P1-01 — Formula editor takes a large share of the mobile viewport
- **Approx. time:** 00:00–00:45
- **Observed:** The formula-editing interface, formatting controls, reference controls and bottom action row occupy much of the screen while the sheet remains visible above.
- **Impact:** The visible spreadsheet area is reduced, making it harder to inspect cells around the active range.
- **Suggested investigation:** Offer a compact/expanded editor; ensure the sheet viewport is recalculated when the editor changes height.
- **Status:** Visible layout trade-off; confirm whether it is unintended.

### P1-02 — Keyboard plus formula editor significantly reduces sheet visibility
- **Approx. time:** 00:00–00:20 and other keyboard-visible moments in this segment
- **Observed:** The Android keyboard occupies the lower screen while the formula editor and spreadsheet controls also remain present.
- **Impact:** A small portion of the sheet remains available for reference selection and inspection.
- **Suggested investigation:** Test keyboard resize/pan behaviour, focus retention, active-cell visibility and bottom controls under Android Chrome/WebView.
- **Status:** Usability concern visible; clipping or a keyboard bug is not conclusively established.

### P1-03 — Formula-reference picking is a multi-step, visually dense interaction
- **Approx. time:** 00:00–00:45
- **Observed:** The interface shows a `Picking`/`Pick` control, reference chips, `Edit Ref`, `+ Multi`, `Peek`, `Done`, formatting controls and formula text.
- **Impact:** Users must understand several modes and controls in a confined mobile layout.
- **Suggested investigation:** Make the active mode and next expected action unmistakable; separate formula-reference controls from unrelated formatting controls where appropriate.
- **Status:** UX complexity observed, not a confirmed functional defect.

### P1-04 — Reference selection and formula text must remain synchronized
- **Approx. time:** 00:15–01:21
- **Observed:** The user selects ranges on the sheet while reference chips and formula text update. The selected ranges and formula are visibly changed during the recording.
- **Impact if faulty:** A stale or mismatched reference could calculate against the wrong cells.
- **Suggested tests:** Change a reference, replace it, add multiple references, remove one, scroll while picking, tap back into the formula text, and cancel/finish selection. Verify cursor position and formula text after every transition.
- **Status:** Important regression-test requirement; no definite desynchronization is proven by the video.

### P1-05 — Formula example changes during editing; validate the intermediate states
- **Approx. time:** Around 00:38–01:18
- **Observed:** The SUMIF expression and selected reference ranges change while the user is in reference-picking mode. At one point the displayed ranges/formula are not the same as the later final expression.
- **Impact:** Intermediate formula states can look invalid while the user is still choosing arguments; the UI should distinguish an unfinished formula from a committed calculation error.
- **Suggested investigation:** Validate only at suitable points, clearly label incomplete arguments, and avoid presenting a transient state as a final error.
- **Status:** Editing sequence observed; not enough evidence to call it a formula-engine bug.

### P1-06 — Range selection overlays and handles need mobile touch testing
- **Approx. time:** 00:20–01:21
- **Observed:** Blue/green range outlines, labels and circular handles appear over spreadsheet cells; a small green autofill handle is also visible.
- **Impact:** On a touchscreen, small handles and overlapping gestures may be difficult to target precisely.
- **Suggested tests:** Drag each handle, start a scroll near a handle, drag beyond viewport edges, select adjacent ranges, and test at different zoom levels.
- **Status:** Test target inferred from visible controls; no accidental gesture is conclusively shown.

### P1-07 — Formula controls compete for limited horizontal and vertical space
- **Approx. time:** 00:35–01:21
- **Observed:** Formatting buttons, reference chips, formula input and action buttons are simultaneously visible in a compact bottom editor.
- **Impact:** Dense controls may increase mis-taps and make the active operation harder to understand.
- **Suggested investigation:** Group secondary formatting controls, allow horizontal scrolling where appropriate, and maintain comfortable touch targets.
- **Status:** Visual density observed.

## 2. Specific formula note

The recording shows a SUMIF workflow using a student table with `Section`, `Mark` and `Pass/Fail` columns. A later visible expression is:

```excel
=SUMIF(C3:C12,"C",D3:D12)
```

That expression is structurally consistent with using the Section column as the criteria range and Mark as the sum range. Earlier intermediate selections/formula text differ while the user is editing. Do **not** report the intermediate formula as a confirmed calculation-engine defect without reproducing the committed result.

## 3. Recommended tests for this segment

1. Open formula editor with keyboard hidden and visible.
2. Start formula editing, select a range, then return to text editing.
3. Replace a reference and verify the formula cursor does not jump unexpectedly.
4. Add/remove multiple references and verify chip colour matches the sheet overlay.
5. Scroll vertically and horizontally while reference-picking.
6. Drag selection handles near screen edges.
7. Collapse/expand the editor and verify no content is hidden.
8. Press Done, Cancel, Android Back and tap outside; verify each action has a clear and consistent result.

## 4. What this segment does not prove

- It does not prove a formula-engine defect.
- It does not prove data loss, undo/redo failure, or broken export.
- It does not expose source code, browser console errors, network failures, or internal state transitions.
- It does not establish that any observed layout is unintended without the product's design specification.
