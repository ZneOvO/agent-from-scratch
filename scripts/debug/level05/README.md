# Historical paused network diagnostics

These opt-in scripts and the corresponding g01 connector-debug artifacts were produced before the user paused diagnosis. They do not run under the repository's ordinary Vitest include patterns. Do not resume them as part of course acceptance. They contain no credentials and never give an HTTP Agent a usable socket, allowing only DNS/TLS preparation.

Normal production PublicTransport/Agent/connector and direct Node TLS succeeded. Explicitly destroying the socket before the pinned-address guard reproduced DNS_ADDRESS_INVALID. This was a synthetic lifecycle counterexample, not proof of the historical real failure's cause. Abort and busy variants were limited probes; their existing results remain historical, not new product verification. The separate CommandCode Fake-IP issue was subsequently reproduced and fixed with a precise domain filter and actual public GET.
