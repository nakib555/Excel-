# Lattice — Complete Video Problem Report

## Source and method

- **Original video:** `1000175454.mp4`
- **Original duration:** 02:41.33
- **Split:** Part 1 covers 00:00–01:21.17; Part 2 covers 01:21.17–02:41.33.
- **Visible environment:** Lattice spreadsheet web app in an Android portrait browser.
- **Review standard:** Only visible behaviours are described as observations. Root causes and unverified failures are labelled as hypotheses or test requirements.

## Executive summary

The strongest visible concern is the mobile working layout: the formula editor and keyboard occupy a large portion of the screen, and multiple views show a substantial blank-looking area below the spreadsheet grid. The formula-reference workflow is also dense, with range overlays, reference chips, formatting controls and completion actions competing for limited space. The merge/unmerge interaction near the end warrants data-integrity testing, but the video does not demonstrate data loss.

## Consolidated problem register

| ID | Approx. original time | Finding | Priority | Evidence status |
|---|---:|---|---|---|
| P1-01 | 00:00–00:45 | Formula editor occupies a large share of mobile viewport | High | Visible layout concern |
| P1-02 | 00:00–00:20 | Keyboard plus editor reduce sheet visibility | High | Visible usability concern |
| P1-03 | 00:00–00:45 | Formula-reference workflow is visually dense | Medium | Visible UX complexity |
| P1-04 | 00:15–01:21 | Reference selection and formula text must stay synchronized | High | Test requirement; no definite mismatch proven |
| P1-05 | 00:38–01:18 | Formula and references change during editing | Medium | Editing sequence observed; not a confirmed engine defect |
| P1-06 | 00:20–01:21 | Range handles and selection overlays need touch testing | Medium | Visible controls; gesture failure not proven |
| P1-07 | 00:35–01:21 | Formatting, reference and formula controls compete for space | Medium | Visible visual density |
| P2-01 | 01:21–02:05; 02:28–02:41 | Large blank-looking region below grid | High | Strong visible layout concern |
| P2-02 | 01:21–02:05; 02:28–02:41 | Grid does not visually fill available vertical space | High | Visible layout concern |
| P2-03 | 01:35–02:20 | Editor and keyboard crowd the working area | High | Visible usability concern |
| P2-04 | 01:35–02:20 | Reference-picking completion/cancellation needs testing | Medium | Test requirement |
| P2-05 | 02:25–02:35 | Merge/unmerge requires data-integrity testing | High | Interaction observed; data loss not proven |
| P2-06 | 02:25–02:41 | Sheet navigation and bottom controls need state testing | Medium | Test requirement |

## Detailed findings

See the companion reports for reproduction-oriented notes:

- `Lattice_Video_Part_1_Problems.md`
- `Lattice_Video_Part_2_Problems.md`

## Recommended fix order

1. **Mobile viewport/layout:** investigate blank space, grid height, editor height and keyboard resizing.
2. **Editing state transitions:** define reliable transitions between normal selection, formula editing, reference picking and formatting.
3. **Reference integrity:** keep selected ranges, reference chips, formula text and cursor position synchronized.
4. **Touch gestures:** test range handles, scrolling, autofill and bottom-sheet dragging for conflicts.
5. **Merge/data integrity:** verify merge/unmerge, undo/redo, formula and formatting preservation.
6. **Visual refinement:** reduce control density, improve hierarchy and maintain usable touch targets.

## QA acceptance checklist

- [ ] Grid expands into available space when editor collapses.
- [ ] No unexplained blank region remains unless it is an intentional design element.
- [ ] Keyboard open/close does not hide essential controls or the active input.
- [ ] Formula text and cursor survive transitions between typing and reference picking.
- [ ] Reference chips, formula tokens and sheet highlights always identify the same ranges.
- [ ] Multi-reference add/remove/replace works correctly.
- [ ] Scrolling and selection-handle dragging do not trigger one another accidentally.
- [ ] Formula validation distinguishes incomplete editing from a committed invalid formula.
- [ ] Merge/unmerge preserves data according to documented behaviour and warns before destructive operations.
- [ ] Undo/redo restores the expected cell values, formulas and formatting.
- [ ] Switching sheets does not silently discard unfinished edits.
- [ ] Layout remains correct at different mobile viewport sizes and zoom levels.

## Important limitations

This is a screen-recording audit, not a source-code audit. The video cannot establish implementation root causes, browser console errors, backend behaviour, export correctness, memory leaks, accessibility compliance, or whether every suspected edge case fails. Treat the suggested causes as investigation leads, reproduce each issue, and only mark it as a confirmed bug after testing.
