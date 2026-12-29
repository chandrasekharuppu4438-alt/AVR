# Chapter 6.6 — Customer Follow-up and Communication Management

## 1. Follow-up Scheduling & Categories
`src/lib/crm/crmCommunications.ts` and `src/components/portal/crm/FollowUpsCommsPanel.tsx` manage structured follow-ups across 9 real estate communication categories:
1. `PHONE_CALL`
2. `WHATSAPP`
3. `SMS`
4. `EMAIL`
5. `PERSONAL_MEETING`
6. `VIDEO_MEETING`
7. `SITE_VISIT_FOLLOW_UP`
8. `PAYMENT_FOLLOW_UP`
9. `OTHER`

Schedule views partition tasks automatically via `classifyFollowUpsBySchedule` into **Overdue**, **Today**, **Upcoming**, **Calendar View**, and **History (Completed / Cancelled)**.

## 2. Lifecycle Actions
- **Schedule**: Links follow-up to customer, lead, owner advisor, date/time, priority, and action notes.
- **Reschedule**: Increments `rescheduleCount`, logs documented reason, and appends an immutable audit record.
- **Complete**: Requires structured `outcome` and optional `nextActionRecommendation`, sets `completedAt`, and logs a `FOLLOW_UP_COMPLETED` event on the customer timeline.
- **Cancel**: Requires documented `cancellationReason` (no silent deletion).

## 3. Seven Approved Communication Templates
`CRM_COMMUNICATION_TEMPLATES` ships 7 approved wording templates (`approvedWording: true`):
1. New Enquiry Acknowledgement (`WHATSAPP`)
2. Property Details Sharing (`EMAIL`)
3. Site Visit Confirmation (`SMS`)
4. Site Visit Reminder (`WHATSAPP`)
5. Post-Visit Feedback (`EMAIL`)
6. Follow-up Reminder (`SMS`)
7. Booking Process Information (`EMAIL`)

`renderCommunicationTemplate` substitutes `{{variable}}` placeholders safely and supports clipboard copy for manual advisor outreach.

## 4. Honest External Provider Adapters & Consent Enforcement
- `WHATSAPP_PROVIDER_ADAPTER`, `SMS_PROVIDER_ADAPTER`, and `EMAIL_PROVIDER_ADAPTER` expose a clean backend-ready `ICommunicationProviderAdapter` interface.
- **Consent Gate First**: If a customer has disabled a channel (`whatsappAllowed`, `smsAllowed`, `emailAllowed`), the adapter returns `PROVIDER_FAILED` with an explicit consent block message.
- **Zero Simulated Delivery**: Until real backend credentials (`WHATSAPP_ACCESS_TOKEN`, `SMS_PROVIDER_API_KEY`, `EMAIL_PROVIDER_API_KEY`, etc.) are provisioned on a trusted server, adapters return `PROVIDER_NOT_CONFIGURED` (`configured: false`). External message delivery is never simulated or marked "sent" in the UI.
- **In-App CRM Notifications**: Distinct `CRMNotification` alerts (`channel: 'IN_APP'`, `externalDeliverySent: false`) notify staff inside the portal without implying external SMS/WhatsApp/Email dispatch.
