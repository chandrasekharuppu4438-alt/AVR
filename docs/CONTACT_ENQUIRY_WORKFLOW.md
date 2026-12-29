# Contact & Enquiry Workflow (Chapter 4.6)

## Form & Validation Layer
- **Component**: `src/components/public/forms/ContactEnquiryForm.tsx`
- **Validator**: `src/lib/enquiryValidation.ts` (`validateEnquiryForm`, `buildEnquiryFingerprint`, `MAX_ENQUIRY_MESSAGE_LENGTH = 500`)

### Validation Rules
- `fullName`: Required, trimmed, minimum 2 characters.
- `mobile`: Required, numeric digits count within valid phone bounds (10–13 digits, optional country code allowed).
- `email`: Required, basic email format check.
- `category`: Required (`ENQUIRY_CATEGORIES`).
- `message`: Optional, capped at 500 characters.
- `consent`: Required explicit opt-in checkbox prior to submission.

### Duplicate Submission Guard
- Uses `buildEnquiryFingerprint(payload)` with an in-memory 60-second cooldown window (`DUPLICATE_WINDOW_MS = 60_000`) to prevent accidental double-clicks or repeated submits.

## Persistence & Firestore Security Boundary
- Submissions reuse the existing `AjaStoreContext.submitLead()` workflow (zero duplicate collections) and generate a unique `leadId` plus audit log entry.
- **Security constraint**: Deployed `firestore.rules` enforce `isVerified() && incoming().ownerId == request.auth.uid` on `/workspaces/{wsId}/leads/{leadId}`. Rules are **not** weakened for anonymous public writes.
- When a user is signed in (`SIGNED_IN_SYNC_READY`), enquiries are eligible for cloud synchronization. Unauthenticated public submissions remain safely in `LOCAL_DEMO_QUEUE`.
- **Production path**: Live anonymous public enquiry persistence should route through a trusted, rate-limited server endpoint (`POST /api/v1/leads`) protected by Firebase App Check and input sanitization.

## Confirmation Page
Upon success, `PublicWebsite` stores `EnquiryConfirmationData` in memory and navigates to `#/enquiry-confirmation` displaying the reference ID, category, venture/plot reference, UTC timestamp, and storage mode notice.
