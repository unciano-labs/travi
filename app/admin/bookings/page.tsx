import { Suspense } from 'react';
import { requireSession, assertRole } from '@/lib/auth-helpers';
import { createAdminClient } from '@/lib/supabase/admin';
import { captureException } from '@/lib/logger';
import BookingsClient from '@/components/admin/BookingsClient';
import { Skeleton } from '@/components/ui/skeleton';

type Embed<T> = T | T[] | null | undefined;
const one = <T,>(v: Embed<T>): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

interface RawBooking {
  id: string;
  booking_ref: string;
  seats: number;
  total_amount: number | string;
  status: 'pending' | 'confirmed' | 'canceled' | 'refunded' | 'completed';
  dispute_status: string;
  dispute_reason?: string | null;
  dispute_opened_at?: string | null;
  created_at: string;
  refunds?: { amount: number | string; status: string; reason: string; created_at: string }[];
  traveler: Embed<{ full_name: string | null; email: string }>;
  tour_schedule: Embed<{
    id: string;
    start_date: string;
    end_date: string;
    tour: Embed<{ title: string; location: string }>;
  }>;
}

export default async function BookingsPage() {
  const { user } = await requireSession();
  await assertRole(user.id, 'admin');

  // Service role: admin console read, authorized above (AGENTS.md §5.3).
  const admin = createAdminClient({ admin: true });

  const fullRes = await admin
    .from('bookings')
    .select(`
      id,
      booking_ref,
      seats,
      total_amount,
      status,
      dispute_status,
      dispute_reason,
      dispute_opened_at,
      created_at,
      refunds:booking_refunds ( amount, status, reason, created_at ),
      traveler:user_profiles!traveler_id (
        full_name,
        email
      ),
      tour_schedule:tour_schedules (
        id,
        start_date,
        end_date,
        tour:tours (
          title,
          location
        )
      )
    `)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  let bookings = fullRes.data as unknown as RawBooking[] | null;
  if (fullRes.error?.code === 'PGRST200' || fullRes.error?.code === '42703') {
    const baseRes = await admin
      .from('bookings')
      .select(`
        id,
        booking_ref,
        seats,
        total_amount,
        status,
        dispute_status,
        created_at,
        traveler:user_profiles!traveler_id (
          full_name,
          email
        ),
        tour_schedule:tour_schedules (
          id,
          start_date,
          end_date,
          tour:tours (
            title,
            location
          )
        )
      `)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (baseRes.error) captureException(baseRes.error, { action: 'BookingsPage base fetch' });
    bookings = baseRes.data as unknown as RawBooking[] | null;
  } else if (fullRes.error) {
    captureException(fullRes.error, { action: 'BookingsPage fetch' });
  }

  const formattedBookings = (bookings || []).map((b) => {
    const travelerProfile = one(b.traveler);
    const schedule = one(b.tour_schedule);
    const tourInfo = schedule ? one(schedule.tour) : null;

    return {
      id: b.id,
      booking_ref: b.booking_ref,
      seats: b.seats,
      total_amount: Number(b.total_amount),
      status: b.status,
      dispute_status: b.dispute_status,
      dispute_reason: b.dispute_reason ?? null,
      dispute_opened_at: b.dispute_opened_at ?? null,
      created_at: b.created_at,
      refunds: (b.refunds ?? []).map((r) => ({ ...r, amount: Number(r.amount) })),
      traveler: travelerProfile,
      tour_schedule: schedule
        ? {
            id: schedule.id,
            start_date: schedule.start_date,
            end_date: schedule.end_date,
            tour: tourInfo,
          }
        : null,
    };
  });

  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-24 w-full rounded-md" />
          <Skeleton className="h-96 w-full rounded-lg" />
        </div>
      }
    >
      <BookingsClient initialBookings={formattedBookings} />
    </Suspense>
  );
}
