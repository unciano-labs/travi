import { requireSession, assertRole } from '@/lib/auth-helpers';
import { createAdminClient } from '@/lib/supabase/admin';
import { captureException } from '@/lib/logger';
import TransportersClient from '@/components/admin/TransportersClient';
import type { AdminPartnerDocument } from '@/components/admin/PartnerReviewPanel';

export default async function TransportersPage() {
  const { user } = await requireSession();
  await assertRole(user.id, 'admin');

  const admin = createAdminClient({ admin: true });

  const fullRes = await admin
    .from('transporter_profiles')
    .select(`
      id,
      user_profile_id,
      display_name,
      company_name,
      transporter_type,
      status,
      phone,
      service_areas,
      description,
      average_rating,
      review_count,
      created_at,
      legal_name,
      tin,
      business_registration_no,
      ltfrb_franchise_no,
      review_note,
      info_requested_at,
      user_profiles ( email )
    `)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  let transporters = fullRes.data as Record<string, unknown>[] | null;
  if (fullRes.error?.code === '42703') {
    const baseRes = await admin
      .from('transporter_profiles')
      .select('*, user_profiles ( email )')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (baseRes.error) captureException(baseRes.error, { action: 'TransportersPage base fetch' });
    transporters = baseRes.data as Record<string, unknown>[] | null;
  } else if (fullRes.error) {
    captureException(fullRes.error, { action: 'TransportersPage fetch' });
  }

  // Get active vehicles counts (and names, for OR/CR documents)
  const { data: allVehicles } = await admin
    .from('vehicles')
    .select('transporter_id, id, name, status')
    .is('deleted_at', null);
  const vehicles = (allVehicles ?? []).filter((v) => v.status === 'active');
  const vehicleNames = new Map((allVehicles ?? []).map((v) => [v.id as string, v.name as string]));

  // KYC documents (metadata only; files are opened with short-lived signed URLs on demand)
  const { data: documents } = await admin
    .from('partner_documents')
    .select('id, owner_profile_id, doc_type, vehicle_id, file_name, status, created_at')
    .eq('partner_type', 'transporter')
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  const docsByOwner = new Map<string, AdminPartnerDocument[]>();
  for (const d of documents ?? []) {
    const list = docsByOwner.get(d.owner_profile_id) ?? [];
    list.push({
      id: d.id,
      doc_type: d.doc_type,
      vehicle_id: d.vehicle_id,
      vehicle_name: d.vehicle_id ? vehicleNames.get(d.vehicle_id) ?? null : null,
      file_name: d.file_name,
      status: d.status,
      created_at: d.created_at,
    });
    docsByOwner.set(d.owner_profile_id, list);
  }

  const formattedTransporters = (transporters || []).map((t) => {
    const rawUserProfile = t.user_profiles as { email: string } | { email: string }[] | null;
    const userProfile = Array.isArray(rawUserProfile) ? rawUserProfile[0] ?? null : rawUserProfile;
    const activeVehicles = vehicles?.filter((v) => v.transporter_id === t.id).length || 0;

    return {
      id: t.id as string,
      display_name: t.display_name as string,
      company_name: (t.company_name as string | null) ?? null,
      transporter_type: t.transporter_type as 'individual' | 'company',
      status: t.status as 'pending' | 'approved' | 'rejected',
      phone: (t.phone as string) ?? '',
      service_areas: (t.service_areas as string[]) ?? [],
      description: (t.description as string | null) ?? null,
      average_rating: Number(t.average_rating ?? 0),
      review_count: Number(t.review_count ?? 0),
      created_at: t.created_at as string,
      user_profiles: userProfile,
      legal_name: (t.legal_name as string | null) ?? null,
      tin: (t.tin as string | null) ?? null,
      business_registration_no: (t.business_registration_no as string | null) ?? null,
      accreditation_no: (t.ltfrb_franchise_no as string | null) ?? null,
      review_note: (t.review_note as string | null) ?? null,
      info_requested_at: (t.info_requested_at as string | null) ?? null,
      activeVehicles,
      documents: docsByOwner.get(t.user_profile_id as string) ?? [],
    };
  });

  return <TransportersClient initialTransporters={formattedTransporters} />;
}
