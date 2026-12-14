# Preserved attempts

No failed evidence directory or log was removed. The final results are browser-01 (fonts), browser-07 (20 gestures), views-05 (18 view/lock journeys), session-01 (L5) and workbench-04 (built UI). Earlier passing workbench-02/03 remain separately identified.

| Attempt | Finding and resolution |
| --- | --- |
| Early routing checks (tool transcript) | Wider cards exposed fixed stubs crossing a neighboring box in the frozen 11/20 corridor, then a shared input trunk. Adaptive stub room limits let the existing lane search use the corridor. All eight original routing tests passed without weakening assertions. This early raw shell output was not separately logged; final affected-01.log contains the passing aggregate. |
| typecheck-01 | Optional location was explicitly undefined under exactOptionalPropertyTypes in the new fixture; changed to an optional spread. |
| typecheck-02 | New L5 fixture state inferred a literal SolutionSpec type although editing returns DraftSolution; explicitly typed DraftSolution. typecheck-03 passed. |
| browser-02 | Harness expected the 5px node drag activation threshold to count toward movement. It now crosses activation and then measures the next exact 24/30px motion. Product threshold unchanged. |
| browser-03 | A sampled edge coordinate hit a port. Harness now checks the actual element at the point before double-clicking a visible edge segment. |
| browser-04/05 | The fixture's growing select option label reflowed its header during a drag and shifted the surface. Fixed fixture header/selection widths. Actual preview/drop tolerance stayed 0.2px. |
| browser-06 | At 150%, a pointer sample followed undo before the DOM frame settled. Added frame synchronization. browser-07 passed all four scales. |
| views-01 | Fixture document scrollbar briefly changed the host geometry. Full-height, overflow-controlled fixture host removes that unrelated reflow. |
| views-02 | Expected center used fractional DOMRect while product consistently uses integer client dimensions. Both values are now recorded and the test uses the declared client-size anchor; product unchanged. |
| views-03 | Fit animation was sampled in different frames for DOM and persisted view. Polling now waits for matching effective transform. |
| views-04 | Playwright locator.click correctly waited forever for a deliberately disabled boundary zoom button. Physical mouse click now tests that boundary without requiring the button to enable. |
| lint-01 | Five unused browser-global declarations in new verification scripts. Removed declarations only; lint-02/03 passed. |
| workbench-01 | Real minimum-window defect: budget notice + tutorial entry + wrapped Canvas commands reduced surface to 560×145.48px. Short-window outer padding and scrollable toolbar/edge actions corrected it; full task card and budget actions remain. workbench-02/03/04 are the preserved actual built UI rechecks. |

Builds 01–05 all succeeded. Later builds correspond to catalog byte/hash normalization, short-window styling, selected-edge toolbar coverage and final padding. No full engineering suite or Windows packaging was attempted in this node.
