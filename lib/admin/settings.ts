import type { PlatformSettingsInput } from '@/lib/schemas/admin-tools';

export interface PlatformSettingsCapabilities {
  hasMinPayout: boolean;
  hasDualApproval: boolean;
}

/**
 * Inspect which optional Phase 2/3 columns exist on the live `platform_settings` row.
 * Using `select('*')` returns every existing column (even when NULL) and omits unmigrated ones.
 */
export function getPlatformSettingsCapabilities(
  row: Record<string, unknown> | null | undefined
): PlatformSettingsCapabilities {
  return {
    hasMinPayout: Boolean(row && Object.prototype.hasOwnProperty.call(row, 'min_payout_amount')),
    hasDualApproval: Boolean(row && Object.prototype.hasOwnProperty.call(row, 'payout_dual_approval_threshold')),
  };
}

/**
 * Build a column-safe update payload and audit diff for `platform_settings` so environments
 * running prior to `20261023120000` / `20261025120000` can still save core fee/escrow settings,
 * while failing loudly if an admin explicitly sends an unmigrated column value.
 */
export function buildPlatformSettingsPatch(
  data: PlatformSettingsInput,
  current: Record<string, unknown> | null | undefined
):
  | {
      ok: true;
      patch: Record<string, unknown>;
      before: Record<string, unknown>;
      capabilities: PlatformSettingsCapabilities;
    }
  | { ok: false; error: string } {
  const capabilities = getPlatformSettingsCapabilities(current);

  if (!capabilities.hasMinPayout && data.min_payout_amount !== undefined) {
    return {
      ok: false,
      error: 'Minimum payout setting requires applying the pending database migration first.',
    };
  }
  if (
    !capabilities.hasDualApproval &&
    data.payout_dual_approval_threshold !== undefined &&
    data.payout_dual_approval_threshold !== null
  ) {
    return {
      ok: false,
      error: 'Two-admin payout threshold requires applying the pending database migration first.',
    };
  }

  const patch: Record<string, unknown> = {
    organizer_fee_percent: data.organizer_fee_percent,
    transporter_fee_percent: data.transporter_fee_percent,
    escrow_holding_days: data.escrow_holding_days,
  };
  if (capabilities.hasMinPayout && data.min_payout_amount !== undefined) {
    patch.min_payout_amount = data.min_payout_amount;
  }
  if (capabilities.hasDualApproval && data.payout_dual_approval_threshold !== undefined) {
    patch.payout_dual_approval_threshold = data.payout_dual_approval_threshold;
  }

  const before: Record<string, unknown> = current
    ? {
        organizer_fee_percent: current.organizer_fee_percent,
        transporter_fee_percent: current.transporter_fee_percent,
        escrow_holding_days: current.escrow_holding_days,
        ...(capabilities.hasMinPayout ? { min_payout_amount: current.min_payout_amount } : {}),
        ...(capabilities.hasDualApproval
          ? { payout_dual_approval_threshold: current.payout_dual_approval_threshold ?? null }
          : {}),
      }
    : {};

  return { ok: true, patch, before, capabilities };
}

