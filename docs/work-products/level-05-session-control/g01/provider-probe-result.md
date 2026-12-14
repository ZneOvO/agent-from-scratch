# CommandCode connectivity probe result

2026-10-10, candidate 5b6bdccb453b967a023e02f5e5f1bf2a5361ec6b. The explicitly selected URL-adjacent credential was parsed; no alternate credential was tried.

The default production public transport rejected preparation for the unauthenticated GET https://api.commandcode.ai/provider/v1/models with OUTBOUND_ADDRESS_BLOCKED: resolved target included a restricted address. publicGetSent=false and model sent=false, elapsed59ms. No provider HTTP status, model response, usage or finishReason exists. POST /chat/completions was never reached; exact model ID was not confirmed by the API. Cumulative canonical permits remain10; no probe permit/consumption was added. The canonical providerProbeResult and retained lock prevent automatic repetition. Evidence and full canonical ledger hash are in provider-probe/.

This does not establish rejection of a US IP by CommandCode or DeepSeek: the application's pre-dispatch guard stopped the request before HTTP. No guard was bypassed, no model probe was retried, and course acceptance remains incomplete under its original fingerprint. Earlier interrupted diagnostics were not resumed or included in this result.
