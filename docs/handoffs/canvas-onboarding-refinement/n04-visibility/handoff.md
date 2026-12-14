# n04 visibility repair handoff

Base: d399ea45f0a04c0a10561eb6fac8976fb0d0a4f2. Branch: codex/canvas-onboarding-n04-visibility. Owner work is complete; real native acceptance and a refreshed ZIP remain with g01.

The g01 native probe showed a real minimized WinForms window while WebView2 still reported document.visibilityState=visible: video currentTime advanced from 1.2718 to 3.0776 over 1.8 seconds with paused=false. The original probe and physical-window facts are copied with source SHA in this node's before-provenance.json. They are g01's observations, not a native test run by this repair Owner.

## Actual host visibility seam

- DesktopWindow computes tutorial visibility from Form.Visible, WindowState != Minimized, WebView.Visible and positive WebView client dimensions. Form Resize/VisibleChanged, WebView VisibleChanged/SizeChanged and completed navigation publish changes; SizeChanged handles restore layout arriving after window state. Notifications are deduplicated, reset at navigation, and sent only to the trusted local document. Disposed controls are ignored.
- Native pushes `{v:1,type:"tutorial.visibility",id:"tutorial-visibility",visible:boolean}`. A readonly `tutorial.visibility` request returns `{visible:boolean}` so a new renderer does not depend on having observed an earlier resize. The request bypasses the file-dialog/close busy guard without touching those operations. Test profiles record actual `tutorial-visibility` events with the real minimized state.
- DesktopBridge begins with native tutorial visibility false until a validated snapshot/event arrives. A newer notification wins over a late initial snapshot. `getTutorialVisibility()` and `subscribeTutorialVisibility(listener)` form an external store; dispose removes listeners. No Run, model, tool, session, queue or configuration action is introduced.
- WorkspaceApp passes its existing stable bridge into TutorialGate. Only TutorialGate subscribes and passes `visible` to the existing player. The player combines that with ordinary document visibility and forwards existing active state to video and motion. The latest host-visible prop is also rechecked before granting RAF visibility credit.
- The player/media remain mounted with the same keys. Existing user pause and reduced-motion/manual-replay preferences govern resume. Hidden video pauses; hidden motion timers stop; restore resumes permitted motion without resetting playhead, frame, focus or reading scope. Browser mode without a native bridge retains its prior document.visibilityState behavior. No global autoplay, window focus or fake document visibility change is used.

## Validation

Exact commands and exits: docs/work-products/canvas-onboarding-refinement/n04-visibility/commands.json.

- Affected Vitest: 4 files / 19 tests, exit 0 (five new host/media tests plus gate, initialization/flush and connection-controller regressions).
- New tests cover valid/invalid native messages, initial snapshot, late snapshot after newer notification, subscription disposal, same video identity/playhead/focus, pause invoked on hide, hidden page not credited, motion-frame freeze/resume, manual pause and reduced-motion preference retention, and ordinary browser behavior. Visibility notifications cause only the readonly visibility query, with no business RPC.
- Typecheck, affected ESLint, dependency-boundary check and C# host compile: exit 0. The initially failing typecheck identified only an outdated typed test fixture, now updated.
- Host compilation uses the locked SDK SHA; the output executable was never launched. All TEMP/TMP and outputs are under the task D paths. No native app, UI, 3210 listener, real model/web request, personal profile/key, full pnpm check or Windows package build was used by this Owner.

## g01 follow-through

Rebuild the host and web bundle into a fresh ZIP. On the isolated Windows desktop, repeat the actual minimize/restore probe for both video and motion; do not assert document.visibilityState must become hidden and do not inject it. Observe real host minimized state plus tutorial-visibility native events, unchanged currentTime/frame while hidden, resumed movement when allowed, and preserved manual pause/reduced-motion settings. Confirm cold autoplay after the native snapshot, initial/restore layout timing, and no reading credit while host-hidden. Keep existing Run/queue progression and same Run identity checks independent of media visibility.

This repair changes no media file, catalog text/version, tutorial revision/scope, business store, runtime or course protocol. The six video source commits and byte hashes remain valid because their visible UI paths are unchanged. The old first ZIP content audit still describes that old artifact only; the new package requires g01's normal updated hash/byte verification. Plan files and archived n04/g01 material are not changed. Preview clipping is a separate assigned repair and is outside this commit.
