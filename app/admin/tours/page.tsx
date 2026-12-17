import { requireSession, assertRole } from '@/lib/auth-helpers';
import { createAdminClient } from '@/lib/supabase/admin';
import { captureException } from '@/lib/logger';
import ToursClient from '@/components/admin/ToursClient';

interface ScheduleRow {
  id: string;
  start_date: string;
  end_date: string;
  capacity: number;
  price_per_person: number | null;
  transport_type: string;
  deleted_at?: string | null;
  bookings?: {
    seats: number;
    status: string;
    deleted_at?: string | null;
  }[];
}

interface TourRow {
  id: string;
  title: string;
  slug: string;
  description: string;
  location: string;
  price_per_person: number;
  duration_days: number;
  status: 'draft' | 'published' | 'archived';
  admin_hold_at?: string | null;
  admin_hold_reason?: string | null;
  cover_image_url: string | null;
  created_at: string;
  organizer_profiles: { display_name: string; company_name: string | null } | { display_name: string; company_name: string | null }[] | null;
  tour_schedules?: ScheduleRow[];
}

export default async function ToursPage() {
  const { user } = await requireSession();
  await assertRole(user.id, 'admin');

  // Service role: admin console read, authorized above (AGENTS.md §5.3).
  const admin = createAdminClient({ admin: true });

  const scheduleSelect = `
    tour_schedules (
      id,
      start_date,
      end_date,
      capacity,
      price_per_person,
      transport_type,
      deleted_at,
      bookings (
        seats,
        status,
        deleted_at
      )
    )
  `;

  const fullRes = await admin
    .from('tours')
    .select(`
      id,
      title,
      slug,
      description,
      location,
      price_per_person,
      duration_days,
      status,
      admin_hold_at,
      admin_hold_reason,
      cover_image_url,
      created_at,
      organizer_profiles (
        display_name,
        company_name
      ),
      ${scheduleSelect}
    `)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  let tours = fullRes.data as unknown as TourRow[] | null;
  if (fullRes.error?.code === '42703') {
    const baseRes = await admin
      .from('tours')
      .select(`
        id,
        title,
        slug,
        description,
        location,
        price_per_person,
        duration_days,
        status,
        cover_image_url,
        created_at,
        organizer_profiles (
          display_name,
          company_name
        ),
        ${scheduleSelect}
      `)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (baseRes.error) captureException(baseRes.error, { action: 'ToursPage base fetch' });
    tours = baseRes.data as unknown as TourRow[] | null;
  } else if (fullRes.error) {
    captureException(fullRes.error, { action: 'ToursPage fetch' });
  }

  const formattedTours = (tours || []).map((t) => {
    const orgProfile = Array.isArray(t.organizer_profiles)
      ? t.organizer_profiles[0] ?? null
      : t.organizer_profiles;

    const liveSchedules = (Array.isArray(t.tour_schedules) ? t.tour_schedules : [])
      .filter((s) => !s.deleted_at)
      .map((s) => ({
        ...s,
        bookings: (s.bookings ?? []).filter((b) => !b.deleted_at),
      }));

    return {
      ...t,
      admin_hold_at: t.admin_hold_at ?? null,
      admin_hold_reason: t.admin_hold_reason ?? null,
      organizer_profiles: orgProfile,
      tour_schedules: liveSchedules,
    };
  });

  return <ToursClient initialTours={formattedTours} />;
}
