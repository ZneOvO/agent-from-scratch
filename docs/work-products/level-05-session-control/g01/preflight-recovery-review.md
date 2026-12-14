# Pre-dispatch recovery review — dispatch frozen

2026-10-10. Source permission and extra R4 A permission are already granted. Manager permits one preparation recovery within that existing exception, not another paid experiment or a new six-request allowance. g01 is not complete.

At candidate 5da119c, Run run-e2ae4dd2-71d9-4db7-84b3-e92529decccd failed with its sole model CallRecord rejected / DNS_ADDRESS_INVALID. Its complete terminal and seq1–19 trace (cursor19, no gaps, final run.completed failed) show zero sent records. Adapter onSent semantics distinguish rejected preparation from an HTTP dispatch. Current total: nine permanent permits = seven known sent, one original unknown, one known rejected. Original evidence and reconciliation are immutable.

Current DNS returns public unicast addresses; independent TLS-only connectors to both addresses also had valid remoteAddress. No HTTP/key/model probe was used. Historical failure does not preserve its raw address/stack/cause; DNS and the socket.remoteAddress validation path both use this error code. Thus the precise historical cause remains unknown; no product or SSRF guard changed. See preflight-diagnosis.json.

The ledger accepts one preDispatchRecovery event only when pinned ledger/terminal/complete trace agree with a sole rejected model Run, actualCalls=[], one exception permit, and the prior exception reconciliation. The next exception chain allows one Run only; aggregate exception permits stay <=6, leaving at most five. Original main10/60, optional single R5repair2/12 and global72 remain. A further failure stops and preserves evidence; no automatic retry or unlock. OldOwnerExited and evidence hashes are independently verified by Manager, not process checks performed by the ledger module.

Validation: logs/predispatch-recovery-budget-final-20261010.txt 7/7, including bad hash/sent trace/gaps no append and shared six-limit/third-Run rejection. Initial two budget logs preserve the old /limit/ assertion mismatch. logs/predispatch-recovery-typecheck-20261010.txt and predispatch-recovery-lint-20261010.txt pass; readonly addition has predispatch-coldrestore-lint. Default resume-after-preflight without enable exits disabled. Latest cold restore is real-recovery-after-preflight-readonly/: production restore completed, signatures remain verifiable, 0 validator/0 starts/no credential read, nine permits and physical hash unchanged. Its browser state remains byte-identical to failure state. Screenshot actually viewed; paused state, complete history and start entry visible. Earlier coldrestore log used old snapshot and timed out; no old evidence files were overwritten.

Manager action after reviewing this commit: set authorization.candidate to final clean integrated candidate and authorization.preDispatchRecovery to pre-dispatch-recovery-metadata-proposal.json; retain original source and extra approval fields. Verify PID33192 exited and hash again; Manager alone removes stale lock. The proposal is an audit of Manager's interpretation of existing user authorization, not a fabricated new user message.

Then, from clean g01 tree with Manager pnpm PATH, run:

`pnpm exec tsx tests/fixtures/level05/real-runner.ts --resume-after-preflight --enable-real`

Log initially to ignored test-results, not tracked evidence (clean guard). Restore real-resumed/browser-state.json.gz, output only new real-resumed-after-preflight/. The original real/ and real-resumed/ directories cannot be overwritten. No R2/R3 replay. Maximum new work is six Runs /35 requests: R4 A <=5, B4 and both R5 chains <=30. Nine+35=44; optional separately reviewed R5 repair <=12 brings conservative ceiling56, always hard72. No paid execution occurred while preparing this checkpoint.

## Executed result — 2026-10-10

Manager integrated candidate7efbc14 and released the reviewed stale lock. The single permitted preparation recovery ran and failed again before HTTP with DNS_ADDRESS_INVALID. Total10permits (7known sent/1unknown/2known rejected), exception2/6 used; no third attempt. The numeric remaining four exception permits do not authorize another Run. Complete terminal/trace/ledger and proof are in real-resumed-after-preflight; runner finally exited, lock retained. Production-path no-fee diagnosis is now required. The preceding command/metadata procedure is historical, not an instruction to execute again.
