import { requireSession, assertRole } from '@/lib/auth-helpers';
import { getPlatformSettingsCapabilities } from '@/lib/admin/settings';
import { PlatformSettingsForm } from '@/components/admin/PlatformSettingsForm';
import { AdminProfileForm } from '@/components/admin/AdminProfileForm';
import PageHeader from '@/components/ui/PageHeader';

export default async function SettingsPage() {
  const { user, profile, supabase } = await requireSession();
  await assertRole(user.id, 'admin');

  // Single-row table with a uuid id: read the latest row (never .eq('id', 1)).
  const { data: settings } = await supabase
    .from('platform_settings')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const capabilities = getPlatformSettingsCapabilities(settings as Record<string, unknown> | null);

  return (
    <>
      <PageHeader
        title="Platform Settings"
        breadcrumbs={[{ title: 'Admin', href: '/admin' }, { title: 'Settings' }]}
      />

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-7">
          <PlatformSettingsForm
            initialSettings={(settings as Record<string, number | string | null | undefined>) || {}}
            supportsMinPayout={capabilities.hasMinPayout}
            supportsDualApproval={capabilities.hasDualApproval}
          />
        </div>

        <div className="col-span-12 lg:col-span-5">
          <AdminProfileForm
            email={user.email ?? ''}
            initialFullName={(profile.full_name as string | null) ?? ''}
          />
        </div>
      </div>
    </>
  );
}
