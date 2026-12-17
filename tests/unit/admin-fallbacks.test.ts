import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getAdminBookingStatsFallback,
  getAdminFinanceSummaryFallback,
  getAuthUserStatusFallback,
} from '@/lib/admin/fallbacks';

function makeChain(limitFn: () => unknown) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    is: () => chain,
    gte: () => chain,
    lt: () => chain,
    in: () => chain,
    order: () => chain,
    limit: limitFn,
  };
  return chain;
}

function makeBookingQueryClient(rows: { status: string; total_amount: number | string; created_at: string }[]) {
  return {
    from: vi.fn((table: string) => {
      if (table === 'platform_settings') {
        return makeChain(() => ({
          maybeSingle: async () => ({ data: { organizer_fee_percent: 10 }, error: null }),
        }));
      }
      if (table === 'user_wallets') {
        return makeChain(async () => ({
          data: [
            { escrow_balance: 4500, available_balance: 1500 },
            { escrow_balance: 9000, available_balance: 3000 },
          ],
          error: null,
        }));
      }
      if (table === 'payout_requests') {
        return makeChain(async () => ({
          data: [{ amount: 2500, status: 'pending' }],
          error: null,
        }));
      }
      return makeChain(async () => ({ data: rows, error: null }));
    }),
  } as unknown as SupabaseClient;
}

describe('admin fallbacks', () => {
  it('aggregates bookings by Asia/Manila month and counts confirmed+completed revenue only', async () => {
    const now = new Date();
    const isoNow = now.toISOString();
    const client = makeBookingQueryClient([
      { status: 'confirmed', total_amount: '1500', created_at: isoNow },
      { status: 'completed', total_amount: 2000, created_at: isoNow },
      { status: 'canceled', total_amount: 5000, created_at: isoNow },
      { status: 'pending', total_amount: 1000, created_at: isoNow },
    ]);

    const stats = await getAdminBookingStatsFallback(client, 6);
    expect(stats).toHaveLength(6);
    const current = stats[stats.length - 1];
    expect(current.bookings).toBe(4);
    expect(current.confirmed).toBe(1);
    expect(current.completed).toBe(1);
    expect(current.canceled).toBe(1);
    expect(current.pending).toBe(1);
    expect(current.revenue).toBe(3500);
  });

  it('computes finance summary metrics, fees, liabilities, and pending payouts', async () => {
    const client = makeBookingQueryClient([
      { status: 'confirmed', total_amount: 10000, created_at: '2026-11-10T05:00:00Z' },
      { status: 'refunded', total_amount: 2000, created_at: '2026-11-11T05:00:00Z' },
      { status: 'canceled', total_amount: 3000, created_at: '2026-11-12T05:00:00Z' },
    ]);

    const summary = await getAdminFinanceSummaryFallback(client, '2026-11-01', '2026-11-25');
    expect(summary).toEqual({
      gmv: 10000,
      paymentsCount: 1,
      platformFees: 1000,
      mdr: 0,
      refunds: 2000,
      refundsCount: 1,
      escrowLiability: 13500,
      availableLiability: 4500,
      pendingPayouts: 2500,
      pendingPayoutsCount: 1,
      needsReviewAmount: 0,
      needsReviewCount: 0,
      ledgerDriftCount: 0,
    });
  });

  it('reads auth ban and last sign-in status per user via Auth Admin API', async () => {
    const getUserById = vi.fn(async (id: string) => ({
      data: {
        user: {
          id,
          banned_until: id === 'u2' ? '2099-01-01T00:00:00Z' : null,
          last_sign_in_at: '2026-11-20T00:00:00Z',
        },
      },
    }));
    const client = { auth: { admin: { getUserById } } } as unknown as SupabaseClient;

    const map = await getAuthUserStatusFallback(client, ['u1', 'u2']);
    expect(map.get('u1')).toEqual({ banned_until: null, last_sign_in_at: '2026-11-20T00:00:00Z' });
    expect(map.get('u2')).toEqual({ banned_until: '2099-01-01T00:00:00Z', last_sign_in_at: '2026-11-20T00:00:00Z' });
  });
});
