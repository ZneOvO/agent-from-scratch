# n05 connection API for n06

## Lifetime and bootstrap

Use **one** `createDesktopBridge()` instance for the whole workspace. n06 owns its `registerFlush` callback and `dispose`; the connection controller never creates or disposes a bridge. First restore the selected non-sensitive `DesktopConnection` from the stable-profile draft/preferences, then construct:

```ts
const controller = new CanvasConnectionController(api, canvasConnectionApi(), bridge, 'model', savedConnection);
await controller.initialize(sessionId);
// Render <CanvasCredentialPanel controller={controller} disabled={semanticRunLocked} />
```

Imports: `apps/web/src/credentials/connection-controller.ts`; `CanvasCredentialPanel` is exported directly and from the existing `components/CredentialPanel.tsx`. Legacy `CredentialPanel`/`CredentialSession` behavior is preserved; n07 owns minimal L5 adaptation. `api` needs `bindCredential`, `revokeCredential`, `getSession` (existing HttpApiClient). `canvasConnectionApi` uses same-origin HTTP only.

`initialize` is once per controller/session and never changes the selected config: GET canvas workspace → bridge identity/list → exact saved metadata match → POST canvas connection → private bridge restore → GET session. If saved metadata differs, it shows a reason and leaves ready=false, with reentry available. Thus the non-sensitive selected connection must be restored **before** construction; new unpacked program paths still use the existing stable-profile config. No default selection of another saved service, no model/tool/probe call. Create a new controller after a backend session change; old opaque references are scoped to the old session.

New connections use `officialConnection(id='model')` (`provider: deepseek`, `api.deepseek.com`, `deepseek-flash`, `thinking: disabled`). The shared pure source is `packages/integrations/src/model-presets.ts`; the old integrations/model export remains available and transport compatibility rules are unchanged.

## Reactive contract

- `subscribe` + `snapshot` support `useSyncExternalStore`.
- Snapshot: `{connection,ready,busy,remembered,binding,message,pendingImport}`. `binding` is the server's `CredentialBindingStatus` with its actual generation. Ready means session bound, **not** remote key/model validated.
- `onEvent(listener)` returns unsubscribe. Events: `{type:'configChanged',connection}`, `{type:'status',status}`, `{type:'ready',connection,binding}`.
- Persist **only** the explicit `connection` payload (id/provider/endpoint/model/options). Never serialize the controller, panel input, imported native reference, or entire status object. Opaque import/reference tokens are private controller memory and are not exposed by snapshots/events.
- Run only when `ready && !busy` and the current method uses the selected metadata/binding generation. Feed `bindingRefs:[{bindingId,generation:binding.generation}]` to v2 run startup.
- `configure(connection)` is the sole semantic config mutation: it clears in-memory key/ref, cancels staged import and revokes backend binding. Provider/endpoint/id changes additionally delete the previous remembered copy. It emits configChanged for the current workspace selection. Main panel fields synchronize committed external changes; status notifications preserve unfinished field edits.
- On level/method switching with different connection metadata, explicitly call configure and mark that method unbound. Do not silently rewrite every independent draft or reuse a previous key. Block semantic switching while `busy` or a Run holds the semantic lock. Switching with unchanged metadata need not call configure.
- `api.getSession()` is the shared backend-status refresh entry if n07 needs to synchronize legacy CredentialSession/L5; do not assume controller events automatically update that separate legacy instance.

## User operations and files

`bind(secret,remember)` explicitly selects metadata, binds locally, refreshes server generation and optionally saves via DPAPI. Remember defaults false. `remember(false)` removes disk storage but leaves the current binding; re-enabling after a restored-and-forgotten connection may require key reentry because renderer never received the restored key. `revoke()` also forgets the persisted copy. `exportFile()` only follows an explicit click and supports manual, imported or remembered credentials.

`importFile()` opens the native dialog and publishes only metadata for review. `confirmImport()` revokes old binding, removes the old remembered record, performs exact POST selection, then confirms the single-use native import token and refreshes GET session. It preserves explicit third-party endpoint/model/options and never auto-remembers. `cancelImport()` invalidates the staged token. Official correction cancels any pending import, requires the visible confirmation, clears credentials and demands a newly entered official key; no imported key is forwarded to another service.

`dispose()` clears key memory, cancels pending import, releases native references and removes listeners. Await it when replacing the controller; bridge ownership stays with n06. Operations serialize via busy; errors show fixed safe messages, never raw exception/vendor text. Controls accept disabled for Run lock. All production callbacks needed by this node already exist; no backend exact-match relaxation was added.
