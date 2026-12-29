# Property Recommendation Engine (Chapter 5.8)

## Design (`src/lib/propertyRecommendations.ts` & `RecommendationPanel.tsx`)
Implements a transparent, explainable, deterministic rule-based matching engine behind an adapter interface (`IPropertyRecommendationService`) so a future AI recommendation provider can plug in cleanly without replacing the deterministic fallback.

## Weighted Scoring Criteria (Max 100 pts across active user inputs)
- **Location Match**: 30 pts (exact district match)
- **Budget Match**: 30 pts (within user-supplied min/max budget)
- **Plot Area Match**: 20 pts (within user-supplied sq yd bounds)
- **Category Match**: 10 pts (venture category match)
- **Feature Match**: 10 pts (proportional match across selected features such as `corner` or facing)

## Ethics & Accuracy Safeguards
- Never invents a visitor's budget or preferences — returns empty array when no preferences are provided.
- Strictly excludes `SOLD`, `RESERVED`, and `BLOCKED` plots from recommendations (`availability === 'AVAILABLE'`).
- Displays the exact point breakdown and match reasons for every suggestion.
- Explicitly labeled `DETERMINISTIC_RULES` — never falsely claims AI intelligence and never promises financial returns or appreciation.
