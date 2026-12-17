import { describe, expect, it } from 'vitest';
import {
  buildPlatformSettingsPatch,
  getPlatformSettingsCapabilities,
} from '@/lib/admin/settings';
import {
  platformSettingsSchema,
  updateAdminProfileSchema,
} from '@/lib/schemas/admin-tools';

describe('platformSettingsSchema', () => {
  it('accepts valid fee percentages (including 0) and optional migrated fields', () => {
    expect(
      platformSettingsSchema.parse({
        organizer_fee_percent: 0,
        transporter_fee_percent: 12.5,
        escrow_holding_days: 0,
      })
    ).toEqual({
      organizer_fee_percent: 0,
      transporter_fee_percent: 12.5,
      escrow_holding_days: 0,
    });
  });

  it('rejects out-of-range fees, fractional days, and non-positive thresholds', () => {
    expect(
      platformSettingsSchema.safeParse({
        organizer_fee_percent: 51,
        transporter_fee_percent: 3,
        escrow_holding_days: 3,
      }).success
    ).toBe(false);

    expect(
      platformSettingsSchema.safeParse({
        organizer_fee_percent: 10,
        transporter_fee_percent: 3,
        escrow_holding_days: 2.5,
      }).success
    ).toBe(false);

    expect(
      platformSettingsSchema.safeParse({
        organizer_fee_percent: 10,
        transporter_fee_percent: 3,
        escrow_holding_days: 3,
        payout_dual_approval_threshold: 0,
      }).success
    ).toBe(false);
  });
});

describe('buildPlatformSettingsPatch', () => {
  const unmigratedRow = {
    id: 'row-1',
    organizer_fee_percent: 10,
    transporter_fee_percent: 3,
    escrow_holding_days: 3,
    updated_at: '2026-08-29T20:22:31.298881+00:00',
    updated_by: null,
  };

  const migratedRow = {
    ...unmigratedRow,
    min_payout_amount: 100,
    payout_dual_approval_threshold: null,
  };

  it('detects missing optional columns and builds a core-only patch on unmigrated rows', () => {
    expect(getPlatformSettingsCapabilities(unmigratedRow)).toEqual({
      hasMinPayout: false,
      hasDualApproval: false,
    });

    const res = buildPlatformSettingsPatch(
      { organizer_fee_percent: 12, transporter_fee_percent: 4, escrow_holding_days: 5 },
      unmigratedRow
    );
    expect(res).toEqual({
      ok: true,
      patch: {
        organizer_fee_percent: 12,
        transporter_fee_percent: 4,
        escrow_holding_days: 5,
      },
      before: {
        organizer_fee_percent: 10,
        transporter_fee_percent: 3,
        escrow_holding_days: 3,
      },
      capabilities: {
        hasMinPayout: false,
        hasDualApproval: false,
      },
    });
  });

  it('refuses migrated-only fields when the live table lacks those columns', () => {
    const minPayoutRes = buildPlatformSettingsPatch(
      {
        organizer_fee_percent: 10,
        transporter_fee_percent: 3,
        escrow_holding_days: 3,
        min_payout_amount: 250,
      },
      unmigratedRow
    );
    expect(minPayoutRes.ok).toBe(false);

    const dualRes = buildPlatformSettingsPatch(
      {
        organizer_fee_percent: 10,
        transporter_fee_percent: 3,
        escrow_holding_days: 3,
        payout_dual_approval_threshold: 5000,
      },
      unmigratedRow
    );
    expect(dualRes.ok).toBe(false);
  });

  it('includes min_payout_amount and payout_dual_approval_threshold when present in schema', () => {
    const res = buildPlatformSettingsPatch(
      {
        organizer_fee_percent: 8,
        transporter_fee_percent: 2,
        escrow_holding_days: 4,
        min_payout_amount: 500,
        payout_dual_approval_threshold: 25000,
      },
      migratedRow
    );
    expect(res).toEqual({
      ok: true,
      patch: {
        organizer_fee_percent: 8,
        transporter_fee_percent: 2,
        escrow_holding_days: 4,
        min_payout_amount: 500,
        payout_dual_approval_threshold: 25000,
      },
      before: {
        organizer_fee_percent: 10,
        transporter_fee_percent: 3,
        escrow_holding_days: 3,
        min_payout_amount: 100,
        payout_dual_approval_threshold: null,
      },
      capabilities: {
        hasMinPayout: true,
        hasDualApproval: true,
      },
    });
  });
});

describe('updateAdminProfileSchema', () => {
  it('allows updating display name without password fields', () => {
    expect(
      updateAdminProfileSchema.parse({
        fullName: '  Super Admin  ',
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      })
    ).toMatchObject({ fullName: 'Super Admin' });
  });

  it('requires current password, min 8 chars, and matching confirmation when changing password', () => {
    expect(
      updateAdminProfileSchema.safeParse({
        fullName: 'Admin',
        currentPassword: '',
        newPassword: 'password123',
        confirmPassword: 'password123',
      }).success
    ).toBe(false);

    expect(
      updateAdminProfileSchema.safeParse({
        fullName: 'Admin',
        currentPassword: 'old-password',
        newPassword: 'short',
        confirmPassword: 'short',
      }).success
    ).toBe(false);

    expect(
      updateAdminProfileSchema.safeParse({
        fullName: 'Admin',
        currentPassword: 'old-password',
        newPassword: 'new-password-123',
        confirmPassword: 'different-password',
      }).success
    ).toBe(false);

    expect(
      updateAdminProfileSchema.safeParse({
        fullName: 'Admin',
        currentPassword: 'old-password',
        newPassword: 'new-password-123',
        confirmPassword: 'new-password-123',
      }).success
    ).toBe(true);
  });
});

