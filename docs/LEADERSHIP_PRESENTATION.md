# Leadership Presentation (Chapter 4.4)

## Design & Content Policy
`LeadershipPage` (`#/leadership` in `src/pages/public/PublicSubPages.tsx`) renders governance role cards sourced from `LEADERSHIP_SLOTS` in `src/data/chapter4PublicContent.ts`:

- **Chairman** (`Chairman Club (CC — Honorary / Governance)`)
- **Senior Executive Leadership** (`Sr ED / ED / DED`)
- **Operations & Compliance Management** (`Management Desk`)

## Integrity Safeguards
- No invented personal names, biographies, or stock executive portraits are used.
- Every slot explicitly carries `isVerified: false` and displays *"To Be Announced (Verified Profile Pending)"*.
- A visible disclosure notice explains that verified profiles and approved photographs will be inserted only after owner and HR/legal confirmation.
