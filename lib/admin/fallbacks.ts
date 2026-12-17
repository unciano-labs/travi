import type { SupabaseClient } from '@supabase/supabase-js';
import type { FinanceSummary } from '@/components/admin/FinanceClient';
import { manilaToday } from '@/lib/datetime';

export interface MonthBookingStats {
  month: string; // YYYY-MM-01 in Asia/Manila
  bookings: number;
  revenue: number;
  pending: number;
  confirmed: number;
  completed: number;
  canceled: number;
  refunded: number;
}

function manilaMonthKey(isoTimestamp: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date(isoTimestamp));
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  return `${year}-${month}-01`;
}

function buildMonthKeys(monthsCount: number): string[] {
  const today = manilaToday();
  const [year, month] = today.split('-').map(Number);
  const keys: string[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(year, month - 1 - i, 1));
    keys.push(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-01`);
  }
  return keys;
}

function manilaRangeBounds(from: string, to: string): { startIso: string; endExclusiveIso: string } {
  const startIso = new Date(`${from}T00:00:00+08:00`).toISOString();
  const endDt = new Date(`${to}T00:00:00+08:00`);
  endDt.setUTCDate(endDt.getUTCDate() + 1);
  return { startIso, endExclusiveIso: endDt.toISOString() };
}

/**
 * Fallback for `admin_booking_stats` RPC when migration 20261025120000 is not yet applied.
 * Aggregates non-deleted bookings by Asia/Manila month.
 */
export async function getAdminBookingStatsFallback(
  admin: SupabaseClient,
  monthsCount: number
): Promise<MonthBookingStats[]> {
  const keys = buildMonthKeys(monthsCount);
  const earliestIso = new Date(`${keys[0]}T00:00:00+08:00`).toISOString();

  const { data: rows } = await admin
    .from('bookings')
    .select('status, total_amount, created_at')
    .is('deleted_at', null)
    .gte('created_at', earliestIso)
    .limit(5000);

  const buckets = new Map<string, MonthBookingStats>(
    keys.map((k) => [
      k,
      { month: k, bookings: 0, revenue: 0, pending: 0, confirmed: 0, completed: 0, canceled: 0, refunded: 0 },
    ])
  );

  for (const row of rows ?? []) {
    const key = manilaMonthKey(row.created_at as string);
    const bucket = buckets.get(key);
    if (!bucket) continue;

    bucket.bookings += 1;
    const status = row.status as string;
    if (status === 'pending') bucket.pending += 1;
    else if (status === 'confirmed') bucket.confirmed += 1;
    else if (status === 'completed') bucket.completed += 1;
    else if (status === 'canceled') bucket.canceled += 1;
    else if (status === 'refunded') bucket.refunded += 1;

    if (status === 'confirmed' || status === 'completed') {
      bucket.revenue += Number(row.total_amount) || 0;
    }
  }

  return keys.map((k) => buckets.get(k)!);
}

/**
 * Fallback for `admin_finance_summary` RPC when migration 20261023120000 / 20261025120000
 * is not yet applied. Computes live GMV, fees, refunds, wallet liabilities, and pending payouts.
 */
export async function getAdminFinanceSummaryFallback(
  admin: SupabaseClient,
  from: string,
  to: string
): Promise<FinanceSummary> {
  const { startIso, endExclusiveIso } = manilaRangeBounds(from, to);

  const [bookingsRes, settingsRes, walletsRes, payoutsRes] = await Promise.all([
    admin
      .from('bookings')
      .select('status, total_amount, created_at')
      .is('deleted_at', null)
      .gte('created_at', startIso)
      .lt('created_at', endExclusiveIso)
      .limit(5000),
    admin.from('platform_settings').select('organizer_fee_percent').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    admin.from('user_wallets').select('escrow_balance, available_balance').limit(5000),
    admin.from('payout_requests').select('amount, status').in('status', ['pending', 'processing']).limit(5000),
  ]);

  const feePercent = Number(settingsRes.data?.organizer_fee_percent ?? 10);
  let gmv = 0;
  let paymentsCount = 0;
  let refunds = 0;
  let refundsCount = 0;

  for (const b of bookingsRes.data ?? []) {
    const amount = Number(b.total_amount) || 0;
    if (b.status === 'confirmed' || b.status === 'completed') {
      gmv += amount;
      paymentsCount += 1;
    } else if (b.status === 'refunded') {
      refunds += amount;
      refundsCount += 1;
    }
  }

  const platformFees = Math.round(gmv * (feePercent / 100) * 100) / 100;
  const escrowLiability = (walletsRes.data ?? []).reduce((sum, w) => sum + (Number(w.escrow_balance) || 0), 0);
  const availableLiability = (walletsRes.data ?? []).reduce((sum, w) => sum + (Number(w.available_balance) || 0), 0);
  const pendingPayouts = (payoutsRes.data ?? []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const pendingPayoutsCount = (payoutsRes.data ?? []).length;

  return {
    gmv,
    paymentsCount,
    platformFees,
    mdr: 0,
    refunds,
    refundsCount,
    escrowLiability,
    availableLiability,
    pendingPayouts,
    pendingPayoutsCount,
    needsReviewAmount: 0,
    needsReviewCount: 0,
    ledgerDriftCount: 0,
  };
}

/**
 * Fallback for `admin_auth_user_status` RPC when migration 20261025120000 is not yet applied.
 * Reads `banned_until` and `last_sign_in_at` for the current page of users via Auth Admin API.
 */
export async function getAuthUserStatusFallback(
  admin: SupabaseClient,
  userIds: string[]
): Promise<Map<string, { banned_until: string | null; last_sign_in_at: string | null }>> {
  const status = new Map<string, { banned_until: string | null; last_sign_in_at: string | null }>();
  const results = await Promise.all(
    userIds.map(async (uid) => {
      const { data } = await admin.auth.admin.getUserById(uid);
      return data?.user ?? null;
    })
  );
  for (const u of results) {
    if (!u) continue;
    const withBan = u as unknown as { id: string; banned_until?: string | null; last_sign_in_at?: string | null };
    status.set(withBan.id, {
      banned_until: withBan.banned_until ?? null,
      last_sign_in_at: withBan.last_sign_in_at ?? null,
    });
  }
  return status;
}

