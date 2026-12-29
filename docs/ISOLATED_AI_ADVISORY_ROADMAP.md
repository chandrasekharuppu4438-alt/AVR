# Submodule 12.4 — Isolated Read-Only AI Advisory Roadmap & Guardrails

## Hard Financial Boundary
AI models are strictly prohibited (`aiFinancialApprovalAllowed: false`) from calculating or overriding commissions, approving or settling wallet payouts, changing plot booking states, or issuing statutory compliance certificates.

## PII Redaction Pre-Filter (`redactPiiForAiPrompt`)
Before any future server-side AI advisory prompt is sent to a backend proxy, deterministic regex scrubbers mask:
- Email addresses (`[REDACTED_EMAIL]`)
- Indian mobile numbers (`[REDACTED_MOBILE]`)
- PAN numbers (`[REDACTED_PAN]`)
- 12-digit Aadhaar numbers (`[REDACTED_AADHAAR]`)

## Honest Adapter Readiness
`getAiGatewayAdapterStatus()` reports `PROVIDER_NOT_CONFIGURED` until server-side `GEMINI_API_KEY` and `AI_PROXY_BASE_URL` are deployed on a trusted backend. Zero simulated LLM responses exist in the frontend.
