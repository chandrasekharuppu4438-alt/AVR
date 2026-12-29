export const MAX_COMPARISON_ITEMS = 4;
const STORAGE_KEY = 'aja_property_compare_v1';
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function addToComparison(current: string[], propertyId: string): string[] {
  if (!SAFE_ID_REGEX.test(propertyId)) return current;
  if (current.includes(propertyId)) return current;
  if (current.length >= MAX_COMPARISON_ITEMS) return current;
  return [...current, propertyId];
}

export function removeFromComparison(current: string[], propertyId: string): string[] {
  return current.filter((id) => id !== propertyId);
}

export function toggleComparison(current: string[], propertyId: string): { next: string[]; limitReached: boolean } {
  if (current.includes(propertyId)) {
    return { next: removeFromComparison(current, propertyId), limitReached: false };
  }
  if (current.length >= MAX_COMPARISON_ITEMS) {
    return { next: current, limitReached: true };
  }
  return { next: addToComparison(current, propertyId), limitReached: false };
}

export function clearComparison(): string[] {
  return [];
}

export function encodeComparisonIds(ids: string[]): string {
  return ids.filter((id) => SAFE_ID_REGEX.test(id)).slice(0, MAX_COMPARISON_ITEMS).join(',');
}

export function decodeComparisonIds(raw?: string | null): string[] {
  if (!raw) return [];
  const unique = new Set<string>();
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (SAFE_ID_REGEX.test(trimmed)) unique.add(trimmed);
    if (unique.size >= MAX_COMPARISON_ITEMS) break;
  }
  return Array.from(unique);
}

export function loadSavedComparisonIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return decodeComparisonIds(parsed.filter((v): v is string => typeof v === 'string').join(','));
  } catch {
    return [];
  }
}

export function saveComparisonIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = ids.filter((id) => SAFE_ID_REGEX.test(id)).slice(0, MAX_COMPARISON_ITEMS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
