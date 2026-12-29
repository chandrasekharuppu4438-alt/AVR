/**
 * Phase 30 — Path A Restricted Public Website Isolation Config
 *
 * When `VITE_RESTRICTED_PUBLIC_ONLY === "true"`, the SPA operates strictly as
 * an informational public website + sanitized property discovery portal:
 * - Disables PlotBookingModal
 * - Disables DifferentialSimulator
 * - Blocks navigation into internal DashboardPortal
 *
 * Default is `false` in development/testing so existing Chapters 1–13 and
 * Phase 14 portal functionality remain 100% preserved.
 */

export interface PublicReleaseCapabilities {
  restrictedPublicOnly: boolean;
  allowPortalAccess: boolean;
  allowPlotBookingModal: boolean;
  allowDifferentialSimulator: boolean;
}

export function isRestrictedPublicOnlyMode(
  envOverride?: Record<string, string | boolean | undefined>
): boolean {
  const source =
    envOverride ??
    ((import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env ?? {});
  const raw = source.VITE_RESTRICTED_PUBLIC_ONLY;
  return raw === true || String(raw ?? '').trim().toLowerCase() === 'true';
}

export function getPublicReleaseCapabilities(
  envOverride?: Record<string, string | boolean | undefined>
): PublicReleaseCapabilities {
  const restrictedPublicOnly = isRestrictedPublicOnlyMode(envOverride);
  return {
    restrictedPublicOnly,
    allowPortalAccess: !restrictedPublicOnly,
    allowPlotBookingModal: !restrictedPublicOnly,
    allowDifferentialSimulator: !restrictedPublicOnly,
  };
}
