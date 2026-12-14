# Historical output side effect

The first full `pnpm check` with the successful threads runner wrote these eight files through pre-existing hard-coded unit-test output paths. Before restoring those historical paths to the fixed g01 base `c22598fec5771fdf41ee196be7d5b85adc5d4a1a`, their newly captured bytes were copied here unchanged. The original repository was not involved.

The three affected tests are `http-budget-gate.test.ts`, `production-authentication.test.ts`, and `production-ledger-gate.test.ts` under `tests/integration/level05`. Their assertions and execution behavior remain unchanged. Output now defaults to ignored `test-results/level05-check`; `LEVEL05_CHECK_EVIDENCE_DIR` explicitly selects an evidence root. The targeted final rerun uses the current g01 root. The successful full check is not rerun for this output-only correction.

These are controlled test-origin evidence, not real-provider validation. Their generated IDs and authentication-key SHA describe isolated test instances.

The focused n07 presentation rerun also used a pre-existing historical fallback because its runner did not set `N03_EVIDENCE_DIR`. Eight tracked outputs were copied byte-for-byte into `g01/browser/presentation` and restored at their historical paths; the two newly generated narrow screenshots were moved to that same g01 directory. The existing environment parameter is now set by the focused runner, and the default fallback is ignored `test-results/n03-presentation-evidence`. No assertion or product behavior changed.
