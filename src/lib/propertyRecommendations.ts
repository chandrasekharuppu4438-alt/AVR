import {
  Property,
  PropertyRecommendation,
  RecommendationMatchReason,
  RecommendationPreferences,
} from '../types/discovery';

/**
 * Adapter interface allowing a future AI recommendation service to be plugged
 * in cleanly while preserving deterministic rule-based recommendations as default.
 */
export interface IPropertyRecommendationService {
  readonly engineType: 'DETERMINISTIC_RULES' | 'AI_HYBRID';
  recommend(
    properties: Property[],
    preferences: RecommendationPreferences,
    limit?: number
  ): PropertyRecommendation[];
}

export function scorePropertyRecommendation(
  property: Property,
  prefs: RecommendationPreferences
): PropertyRecommendation {
  const reasons: RecommendationMatchReason[] = [];

  if (prefs.preferredDistrict && prefs.preferredDistrict !== 'ALL') {
    const matched = property.location.district.toLowerCase() === prefs.preferredDistrict.toLowerCase();
    reasons.push({
      criterion: 'LOCATION',
      label: matched
        ? `Matches preferred district (${property.location.district})`
        : `Different district (${property.location.district})`,
      score: matched ? 30 : 0,
      maxScore: 30,
      matched,
    });
  }

  if (typeof prefs.maxBudget === 'number' || typeof prefs.minBudget === 'number') {
    const minB = typeof prefs.minBudget === 'number' ? prefs.minBudget : 0;
    const maxB = typeof prefs.maxBudget === 'number' ? prefs.maxBudget : Number.POSITIVE_INFINITY;
    const matched = property.totalPrice >= minB && property.totalPrice <= maxB;
    reasons.push({
      criterion: 'BUDGET',
      label: matched
        ? 'Within selected budget range'
        : property.totalPrice > maxB
        ? 'Above selected maximum budget'
        : 'Below selected minimum budget',
      score: matched ? 30 : 0,
      maxScore: 30,
      matched,
    });
  }

  if (typeof prefs.minAreaSqYd === 'number' || typeof prefs.maxAreaSqYd === 'number') {
    const minA = typeof prefs.minAreaSqYd === 'number' ? prefs.minAreaSqYd : 0;
    const maxA = typeof prefs.maxAreaSqYd === 'number' ? prefs.maxAreaSqYd : Number.POSITIVE_INFINITY;
    const matched = property.areaSqYd >= minA && property.areaSqYd <= maxA;
    reasons.push({
      criterion: 'AREA',
      label: matched
        ? `Matches plot size range (${property.areaSqYd} sq yd)`
        : `Outside preferred plot size (${property.areaSqYd} sq yd)`,
      score: matched ? 20 : 0,
      maxScore: 20,
      matched,
    });
  }

  if (prefs.preferredCategory && prefs.preferredCategory !== 'ALL') {
    const matched = property.category === prefs.preferredCategory;
    reasons.push({
      criterion: 'CATEGORY',
      label: matched ? `Matches category (${property.category})` : `Category: ${property.category}`,
      score: matched ? 10 : 0,
      maxScore: 10,
      matched,
    });
  }

  if (prefs.requiredFeatures.length > 0) {
    const matchedCount = prefs.requiredFeatures.filter((req) => {
      const want = req.toLowerCase();
      return (
        (want === 'corner' && property.isCorner) ||
        property.facing.toLowerCase() === want ||
        property.features.some((f) => f.label.toLowerCase().includes(want))
      );
    }).length;
    const maxScore = 10;
    const score = Math.round((matchedCount / prefs.requiredFeatures.length) * maxScore);
    reasons.push({
      criterion: 'FEATURE',
      label: `Matched ${matchedCount} of ${prefs.requiredFeatures.length} selected feature(s)`,
      score,
      maxScore,
      matched: matchedCount === prefs.requiredFeatures.length,
    });
  }

  const maxPossibleScore = reasons.reduce((sum, r) => sum + r.maxScore, 0);
  const totalScore = reasons.reduce((sum, r) => sum + r.score, 0);
  const matchPercentage = maxPossibleScore > 0 ? Math.round((totalScore / maxPossibleScore) * 100) : 0;

  return {
    property,
    totalScore,
    maxPossibleScore,
    matchPercentage,
    reasons,
    engineType: 'DETERMINISTIC_RULES',
  };
}

export const deterministicRecommendationService: IPropertyRecommendationService = {
  engineType: 'DETERMINISTIC_RULES',
  recommend(properties, preferences, limit = 4) {
    const hasPreferences =
      Boolean(preferences.preferredDistrict && preferences.preferredDistrict !== 'ALL') ||
      typeof preferences.maxBudget === 'number' ||
      typeof preferences.minBudget === 'number' ||
      typeof preferences.minAreaSqYd === 'number' ||
      typeof preferences.maxAreaSqYd === 'number' ||
      Boolean(preferences.preferredCategory && preferences.preferredCategory !== 'ALL') ||
      preferences.requiredFeatures.length > 0;

    // Never invent user preferences — return empty if user has not provided any.
    if (!hasPreferences) return [];

    // Strictly recommend AVAILABLE properties only (never SOLD/BLOCKED/RESERVED).
    return properties
      .filter((p) => p.availability === 'AVAILABLE')
      .map((p) => scorePropertyRecommendation(p, preferences))
      .filter((rec) => rec.totalScore > 0)
      .sort((a, b) => b.matchPercentage - a.matchPercentage || a.property.totalPrice - b.property.totalPrice)
      .slice(0, Math.max(1, limit));
  },
};
