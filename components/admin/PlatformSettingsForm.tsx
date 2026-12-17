'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { updatePlatformSettings } from '@/actions/admin';
import { formatManilaDateTime } from '@/lib/format';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import CardBox from '@/components/ui/CardBox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface PlatformSettingsFormProps {
  initialSettings: Record<string, number | string | null | undefined>;
  supportsMinPayout?: boolean;
  supportsDualApproval?: boolean;
}

function toStringValue(value: number | string | null | undefined, fallback: string): string {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value);
}

export function PlatformSettingsForm({
  initialSettings,
  supportsMinPayout = true,
  supportsDualApproval = true,
}: PlatformSettingsFormProps) {
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(
    typeof initialSettings?.updated_at === 'string' ? initialSettings.updated_at : null
  );

  // ?? not ||: a stored 0 is a real value. Store as strings so clearing an input doesn't snap to 0 mid-edit.
  const [organizerFee, setOrganizerFee] = useState(() =>
    toStringValue(initialSettings?.organizer_fee_percent, '10')
  );
  const [transporterFee, setTransporterFee] = useState(() =>
    toStringValue(initialSettings?.transporter_fee_percent, '3')
  );
  const [escrowHoldingDays, setEscrowHoldingDays] = useState(() =>
    toStringValue(initialSettings?.escrow_holding_days, '3')
  );
  const [minPayoutAmount, setMinPayoutAmount] = useState(() =>
    toStringValue(initialSettings?.min_payout_amount, '100')
  );
  // Maker-checker threshold (₱). Empty = off (NULL in the database).
  const [threshold, setThreshold] = useState<string>(
    initialSettings?.payout_dual_approval_threshold == null
      ? ''
      : String(initialSettings.payout_dual_approval_threshold)
  );

  const clearFeedback = () => {
    setSuccess(false);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const parsedOrgFee = Number(organizerFee.trim());
    if (organizerFee.trim() === '' || !Number.isFinite(parsedOrgFee)) {
      setErrorMsg('Enter a valid organizer fee percentage (0–50).');
      return;
    }

    const parsedTransFee = Number(transporterFee.trim());
    if (transporterFee.trim() === '' || !Number.isFinite(parsedTransFee)) {
      setErrorMsg('Enter a valid transporter fee percentage (0–50).');
      return;
    }

    const parsedHoldingDays = Number(escrowHoldingDays.trim());
    if (escrowHoldingDays.trim() === '' || !Number.isInteger(parsedHoldingDays)) {
      setErrorMsg('Escrow holding period must be a whole number of days (0–60).');
      return;
    }

    let parsedMinPayout: number | undefined;
    if (supportsMinPayout) {
      parsedMinPayout = Number(minPayoutAmount.trim());
      if (minPayoutAmount.trim() === '' || !Number.isFinite(parsedMinPayout) || parsedMinPayout <= 0) {
        setErrorMsg('Enter a valid minimum payout amount greater than ₱0.');
        return;
      }
    }

    let parsedThreshold: number | null | undefined;
    if (supportsDualApproval) {
      const trimmed = threshold.trim();
      if (trimmed === '') {
        parsedThreshold = null;
      } else {
        const n = Number(trimmed);
        if (!Number.isFinite(n) || n <= 0) {
          setErrorMsg('Dual-approval threshold must be greater than ₱0 (or leave empty to turn off).');
          return;
        }
        parsedThreshold = n;
      }
    }

    setIsSaving(true);
    const res = await updatePlatformSettings({
      organizer_fee_percent: parsedOrgFee,
      transporter_fee_percent: parsedTransFee,
      escrow_holding_days: parsedHoldingDays,
      ...(supportsMinPayout ? { min_payout_amount: parsedMinPayout } : {}),
      ...(supportsDualApproval ? { payout_dual_approval_threshold: parsedThreshold } : {}),
    });

    if (res.success) {
      setSuccess(true);
      if (res.updatedAt) setLastUpdatedAt(res.updatedAt);
      router.refresh();
    } else {
      setErrorMsg(res.error || 'Failed to update settings');
    }
    setIsSaving(false);
  };

  return (
    <CardBox className="h-full">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h5 className="card-title">Billing & Escrow Settings</h5>
          <p className="text-sm text-muted-foreground">Manage global platform fees and payment hold periods.</p>
        </div>
        {lastUpdatedAt && (
          <p className="text-xs text-muted-foreground">
            Last saved {formatManilaDateTime(lastUpdatedAt)}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="organizer_fee_percent">Organizer Fee (%)</Label>
            <Input
              id="organizer_fee_percent"
              type="number"
              name="organizer_fee_percent"
              step="0.1"
              min="0"
              max="50"
              value={organizerFee}
              onChange={(e) => {
                setOrganizerFee(e.target.value);
                clearFeedback();
              }}
            />
            <p className="text-xs text-muted-foreground">Platform fee applied to organizers on tours.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="transporter_fee_percent">Transporter Fee (%)</Label>
            <Input
              id="transporter_fee_percent"
              type="number"
              name="transporter_fee_percent"
              step="0.1"
              min="0"
              max="50"
              value={transporterFee}
              onChange={(e) => {
                setTransporterFee(e.target.value);
                clearFeedback();
              }}
            />
            <p className="text-xs text-muted-foreground">Platform fee applied to independent transporters.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="escrow_holding_days">Escrow Holding Period (Days)</Label>
            <Input
              id="escrow_holding_days"
              type="number"
              name="escrow_holding_days"
              min="0"
              max="60"
              value={escrowHoldingDays}
              onChange={(e) => {
                setEscrowHoldingDays(e.target.value);
                clearFeedback();
              }}
            />
            <p className="text-xs text-muted-foreground">Days after the trip ends before funds clear (disputes allowed until then).</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="min_payout_amount">Minimum Payout (₱)</Label>
            <Input
              id="min_payout_amount"
              type="number"
              name="min_payout_amount"
              step="0.01"
              min="1"
              disabled={!supportsMinPayout}
              className={!supportsMinPayout ? 'bg-muted/50' : undefined}
              value={minPayoutAmount}
              onChange={(e) => {
                setMinPayoutAmount(e.target.value);
                clearFeedback();
              }}
            />
            <p className="text-xs text-muted-foreground">
              {supportsMinPayout
                ? 'Smallest withdrawal a partner can request.'
                : 'Uses the default ₱100 until the pending money-integrity migration is applied.'}
            </p>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="payout_dual_approval_threshold">Two-admin payout approval from (₱)</Label>
            <Input
              id="payout_dual_approval_threshold"
              type="number"
              name="payout_dual_approval_threshold"
              step="0.01"
              min="1"
              disabled={!supportsDualApproval}
              className={!supportsDualApproval ? 'bg-muted/50' : undefined}
              placeholder="Off"
              value={threshold}
              onChange={(e) => {
                setThreshold(e.target.value);
                clearFeedback();
              }}
              aria-describedby="payout_dual_approval_threshold_hint"
            />
            <p id="payout_dual_approval_threshold_hint" className="text-xs text-muted-foreground">
              {supportsDualApproval
                ? 'Payouts of this amount or more must be approved by one admin and marked paid by a different admin. Leave empty to turn this off.'
                : 'Requires the pending admin-tooling database migration before a threshold can be configured (currently off).'}
            </p>
          </div>
        </div>

        {errorMsg && (
          <Alert variant="lighterror">
            <AlertCircle />
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        )}
        {success && (
          <Alert variant="lightsuccess">
            <CheckCircle2 />
            <AlertDescription>Settings updated successfully!</AlertDescription>
          </Alert>
        )}

        <div className="flex justify-end">
          <Button type="submit" disabled={isSaving}>
            {isSaving && <Loader2 className="animate-spin" />}
            Save Settings
          </Button>
        </div>
      </form>
    </CardBox>
  );
}
