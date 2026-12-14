# n04 controlled canvas integration

Entry: `apps/web/src/editor/sharedcanvas/index.ts`. `TeachingCanvas` is independent of WorkspaceApp and the old loop/session editor. Import its CSS through the component. Its parent must provide a nonzero height (the fixture uses the remaining height of a flex column).

## Controlled state and events

```tsx
<TeachingCanvas
  documentKey={`${workspaceId}:${levelId}:${restorationGeneration}`}
  level={level}
  graph={draft.graph}
  editorState={draft.editorState}
  semanticLocked={runIsActive}
  diagnostics={diagnostics}
  observation={selectedRunObservation}
  onChange={(next, change) => {
    setDraft(next); // Accept graph + layout together; do not debounce the controlled props.
    void store.save(next); // Serialize persistence; await store.flush() at native close.
    // change.semantic is false for positions, viewport, curves, selection and names.
  }}
/>
```

Optional props: `location: {nodeId, port?}` opens/fits the indicated visible node; `onLocate` reports node selection; `createConfig(component)` supplies the actual common model/tool settings for newly added instances. It must return non-sensitive component configuration, never credentials. Default LLM config chooses the graph's first model binding and requests 512 output tokens; tools are empty until the caller supplies the unlocked common tool configuration. System prompt text has a local field. The host owns the full shared model/tool settings panels and can update graph configs through the same controlled document.

`documentKey` changes only when replacing/restoring a document, changing workspace/level, or accepting an external method snapshot; this resets ephemeral undo/port-selection state. Do not change it on every save/revision or Run. The canvas emits edits synchronously, keeping one current document reference for callbacks. History retains up to 80 snapshots; a drag is one transaction. Selection and viewport changes don't create undo steps. Running locks semantic edits and undo/redo, while allowing node/curve/viewport layout. The host remains responsible for authoritative run locking.

`CanvasChange.reason`: add, duplicate, delete, connect, reconnect, config, entry, undo, redo, node-layout, keyboard-move, viewport, curve, display-name, selection. The semantic flag reflects an actual graph difference (including undo/redo), not a proof of a server method hash. Recompute method identity through n02/n03. Graph and editor state are separate DTOs even when saved atomically in the same record.

`createCanvasDraftStore(namespace)` is an optional IndexedDB adapter. Use an explicit workspace/level namespace. `save` snapshots and validates both DTOs, writes serialized transactions, and resolves after transaction completion. `flush` waits pending saves and rejects on storage failure; register it with the desktop bridge, or register the host's equivalent draft transaction barrier. A plain onChange callback is not a durable-save acknowledgement. This utility does not migrate old session data or store scores/Run authority.

## Interaction and port contract

Components come from `teachingComponentsForLevel`. Source and target handle directions are explicit even when both use `text` or `messages`. The registry's `canvasPort(...,'output'|'input')`, `canvasConnectionError`, and `connectCanvasEdge` are the only connection authority. Same-type misuse is accepted. A successful reconnect replaces the old edge and occupied input together; empty, invalid or Escape-cancelled reconnect never mutates the graph. A control connection requires the caller/compiler to validate explicit entry; adding history/branch components creates no enter/repeat wiring.

Tool requests are a single original ModelResponse envelope; the canvas does not manufacture name/arguments ports or reassemble source identity. Control edges are purple/dashed; data edges blue/solid. The default view hides control ports in L1–3 and shows them in L4; the user can toggle them. Only the component shelf is level-filtered, preserving earlier inherited nodes.

React Flow nodes/edges/viewport are controlled. Coordinates, display names, selection and edge bend points stay solely in CanvasEditorState. Each custom edge uses two cubic segments meeting at one draggable bend point. The bend is moved with pointer capture plus canvas-owned capturing pointer listeners: these survive React Flow replacing the selected SVG/portal DOM. Pointer release commits the final coordinate before ending the history transaction; cancel/unmount cleans listeners. This is a custom implementation, not an assumed built-in curved-edge editor.

React Flow node measurements are retained as canvas-local UI metadata and returned on controlled nodes. They are not part of CanvasEditorState, do not trigger persistence and reset with the documentKey-mounted canvas. This prevents ordinary host polling/save renders from hiding nodes or removing their edges while keyboard focus is active. See [native focus follow-up](focus-followup/diagnosis.md).

Keyboard: Tab to node/edge/port buttons. Enter/Space selects a node or edge. Node arrow keys move by 10 graph units. Select an output port button then an input port button to connect; mismatches leave the draft unchanged and identify the input. Delete deletes the selection when focused in the canvas; “删除所选” is also a normal keyboard button. Selecting an SVG edge by keyboard moves focus to that stable HTML action because the library replaces its selected SVG; Delete or Enter then works without a lost focus. Ctrl/Cmd+Z undoes, Shift+Ctrl/Cmd+Z redoes. Escape cancels pending connection/reconnection. A selected bend button supports arrow keys as well as dragging. Toolbar fit/zoom and panning expose larger graphs.

## Actual Run I/O

`CanvasObservation = {runId, status, sourceMap: CanvasSourceMap, evidence: ExecutionEvidence}`. Pass ONLY the selected Run's immutable evidence/map. `nodeObservations` returns nothing when runId differs from evidence.runId. It joins runtime activation node IDs through sourceMap.nodes, retaining distinct loop activations, actual input sources, outputs, runtime/visible port mappings and matching activation model/tool calls. It never invents output from the last model answer, borrows an older Run, or treats the existence of a node as execution evidence. Status and Run ID remain visible when reading an old/partial result; parent n06 supplies method/task status and eligibility.

## Fifth-level preservation adapter

`session-adapter.ts` exports `preserveCanvasForSession(graph, editorState, projectedSolution, sourceMap, previousEditorState)` and `preservedCanvasFromSession(editorState)`.

The forward adapter accepts a successful n02 compiler's SolutionSpec and source map for the SAME graph; it does not compile, authenticate completion or claim compatibility with the course importer. It returns the projected solution unchanged; copies absent runtime-node positions from their visible source; preserves existing L5 positions, selectedNodeId, collapsedNodeIds, view, fieldValues (including loop/session controls), and autoHistoryEnabled; and stores the original independent graph/layout under fieldValues.canvasV2. The reverse helper recovers that preserved original snapshot. It deliberately does not infer a new visible graph from arbitrary edited L5 primitives. Existing `SessionKernelEditor`, `LoopEditor`, `wiringCommand`, `applySessionEditorCommand`, archives, session identity, and 5/4 rules are untouched.

**Required n07 course adaptation, not completed by n04:** `packages/levels/src/session-control.ts#importBuildLoopToSession` requires kind `branch`; `sessionRoundReference` and `sessionRoundScope` use `tools.execute.inputs.response`, a state-reference history and a direct setter→LLM/state-input continuation. New n02 projection instead contains `branch.tools`, `tools.execute.inputs.toolRequests`, `history.read`, and `history/init` + `history/update` plumbing. See existing n02 witness `docs/work-products/first-four-canvas-experience/n02/witnesses/execution-7.json` for the minimal actual loop/source map; its branch, tool and history nodes demonstrate these differences. The existing course importer rejects that projection today. n07 must adapt the inheritance seam against the new verified projection without resetting L5 control data. N04 does not rename these primitives or silently synthesize an old loop.

## Pinned library/API references

Verified 2026-11-01: `@xyflow/react` **12.10.2**, MIT; direct `@xyflow/system` **0.0.76**, fixed in pnpm-lock. React remains 19.2.8. The official docs were checked, then API compatibility checked against the installed 12.10.2 types/implementation (the live website may describe newer releases):

- [ReactFlow props](https://reactflow.dev/api-reference/react-flow) — controlled nodes/edges/viewport, onNodesChange/onEdgesChange/onViewportChange, onConnect, isValidConnection, connectionRadius, onReconnect* and reconnectRadius.
- [Reconnect example](https://reactflow.dev/examples/edges/reconnect-edge) — endpoint reconnection lifecycle. We deliberately retain the old graph on unsuccessful termination instead of deleting the edge.
- [Custom edges](https://reactflow.dev/learn/customization/custom-edges) — BaseEdge and EdgeLabelRenderer. Bend geometry, pointer capture, final-coordinate commit and keyboard handling are our own implementation.

These are documentation/dependency retrievals; no model or course-webpage calls were made.
