import { z } from 'zod';
import { passwordSchema } from '@/lib/schemas/auth';

// zod schemas for the admin console tooling (Phase 3.11): users, payouts, payment reviews,
// tour moderation, finance filters, settings and CSV exports.

export const uuidSchema = z.string().uuid('Invalid id');

export const platformSettingsSchema = z.object({
  organizer_fee_percent: z
    .number()
    .finite('Enter a valid organizer fee')
    .min(0, 'Organizer fee must be 0% or higher')
    .max(50, 'Organizer fee cannot exceed 50%'),
  transporter_fee_percent: z
    .number()
    .finite('Enter a valid transporter fee')
    .min(0, 'Transporter fee must be 0% or higher')
    .max(50, 'Transporter fee cannot exceed 50%'),
  escrow_holding_days: z
    .number()
    .int('Escrow holding days must be a whole number')
    .min(0, 'Escrow holding period must be 0 days or higher')
    .max(60, 'Escrow holding period cannot exceed 60 days'),
  min_payout_amount: z
    .number()
    .finite('Enter a valid minimum payout amount')
    .positive('Minimum payout must be greater than ₱0')
    .max(1_000_000, 'Minimum payout cannot exceed ₱1,000,000')
    .optional(),
  // Pesos. null = maker-checker off. Omitted = unchanged.
  payout_dual_approval_threshold: z
    .number()
    .finite('Enter a valid dual-approval threshold')
    .positive('Dual-approval threshold must be greater than 0')
    .max(100_000_000)
    .nullable()
    .optional(),
});

export type PlatformSettingsInput = z.infer<typeof platformSettingsSchema>;

export const updateAdminProfileSchema = z
  .object({
    fullName: z.string().trim().min(1, 'Display name is required').max(200, 'Display name is too long'),
    currentPassword: z.string().optional(),
    newPassword: z.string().optional(),
    confirmPassword: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    const newPw = v.newPassword ?? '';
    const curPw = v.currentPassword ?? '';
    const confPw = v.confirmPassword ?? '';
    const wantsPasswordChange = newPw.length > 0 || confPw.length > 0;
    if (!wantsPasswordChange) return;

    if (!curPw) {
      ctx.addIssue({
        code: 'custom',
        message: 'Enter your current password to set a new one.',
        path: ['currentPassword'],
      });
    }
    const parsedPw = passwordSchema.safeParse(newPw);
    if (!parsedPw.success) {
      ctx.addIssue({
        code: 'custom',
        message: parsedPw.error.issues[0]?.message ?? 'Invalid new password',
        path: ['newPassword'],
      });
    }
    if (newPw !== confPw) {
      ctx.addIssue({
        code: 'custom',
        message: 'New passwords do not match.',
        path: ['confirmPassword'],
      });
    }
  });

export const ROLE_VALUES = ['admin', 'traveler', 'organizer', 'transporter'] as const;
export type RoleValue = (typeof ROLE_VALUES)[number];

export const modifyUserRoleSchema = z.object({
  userProfileId: uuidSchema,
  role: z.enum(ROLE_VALUES),
  operation: z.enum(['grant', 'revoke']),
});

export const suspendUserSchema = z.object({
  userProfileId: uuidSchema,
  suspend: z.boolean(),
  reason: z.string().trim().max(500).optional(),
}).refine((v) => !v.suspend || (v.reason && v.reason.length >= 3), {
  message: 'Give a reason for the suspension (at least 3 characters).',
  path: ['reason'],
});

export const payoutReferenceSchema = z.string().trim().min(1, 'Reference number is required').max(100);
export const payoutReasonSchema = z.string().trim().max(500).optional();

export const resolvePaymentReviewSchema = z.object({
  paymentId: uuidSchema,
  note: z.string().trim().min(3, 'Add a note (at least 3 characters).').max(1000),
});

export const unpublishTourSchema = z.object({
  tourId: uuidSchema,
  reason: z.string().trim().min(3, 'Give a reason (at least 3 characters).').max(1000),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

// Finance range / export filters (Manila dates, inclusive). Both optional.
export const dateRangeSchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
}).refine((v) => !v.from || !v.to || v.from <= v.to, { message: '"From" must be on or before "To".', path: ['from'] });

export const TRANSPORT_STATUSES = ['pending', 'accepted', 'declined', 'canceled', 'completed'] as const;
export type TransportStatus = (typeof TRANSPORT_STATUSES)[number];

export const EXPORT_KINDS = ['bookings', 'payments', 'refunds', 'payouts', 'ledger'] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];
export const exportKindSchema = z.enum(EXPORT_KINDS);

// Users search: letters, digits and the characters that appear in names/emails. Anything else is
// dropped so the value is safe inside a PostgREST .or() filter string (AGENTS.md §5.4).
export function sanitizeSearch(value: string | undefined | null, max = 80): string {
  return (value ?? '').replace(/[^\p{L}\p{N}@._+\- ]/gu, '').trim().slice(0, max);
}

export function pageNumber(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n > 0 && n < 10_000 ? n : 1;
}

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
