# g01 production source checkpoint

Base: 9549f375f0027f083054df390dcdbb9adf8ab445. Approved plan bytes are unchanged.

The only shipped content changed by g01 before packaging is launcher 使用说明.txt source: dynamic tutorial counts, active entry starts at the appropriate first page, unfinished mandatory intro resumes, eight muted recordings. No production runtime, controller, evaluation or budget semantics changed.

Engineering fixes: precisely exclude the frozen approved reference CJS from ESLint; separate six Playwright workshop-guidance specs from Vitest; update six stale unit files to current settings dialogs, stable node identities and explicit current/legacy budget limits. All original wire/undo/lock/zero-dispatch assertions remain.

## Executed checks

External root: D:/CodexTaskData/workshop-runtime-guidance-polish/g01.

- Offline frozen install: exit 0; 384 packages reused, 0 downloaded.
- check-01: exit 1, frozen reference CJS lint errors; later exact ignore authorized by Manager.
- check-02: exit 1, 6 mis-collected Playwright suites and 9 stale assertions; 1119 tests passed. No build ran.
- affected-01: exit 0, 6 files / 67 tests.
- check-03: exit 0, lint + boundaries + typecheck + 112 files / 1128 tests + production build. BUDGET_BASELINE_FIXTURE points to n01/baseline-v2; original signed compatibility cases ran. budget-compat-final.json is their current observation report.
- harness-lint-01: exit 1 for missing browser fetch global declaration in new native feedback harness; fixed declaration only.
- harness-lint-02/03: exit 0. These cover native harness additions made while check-03 was running; they do not change production dist.

Native harnesses use task-specific profiles and CreateDesktop only. Fresh unmodified ZIP verification precedes separate fixture-copy tests. Native verification and packaging results will be added in the final handoff; this checkpoint alone does not assert their completion.

Final command-audit note: harness-lint-02/03 above are tool-return exit codes without separate log files. Later harness-lint-04/05 and harness-typecheck-01 returned shell exit 0 but their logs contain only pnpm installation status; they are not used as proof that the intended subcommand ran. Final harness validation uses the explicit fixed Node executable with eslint/tsc paths (see commands.md). The check-03 log independently shows the complete production lint/typecheck/test/build chain and remains valid.
