import { z } from 'zod';
import { TOTAL_PLOTS, VALID_COLOR_KEYS } from '../constants.ts';

export const plotColorKeySchema = z.enum(VALID_COLOR_KEYS);
export const plotStatusSchema = z.enum(['available', 'reserved', 'sold']);

export const enquirySchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.').max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{8,20}$/, 'Please enter a valid contact phone number.'),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  plotNumbers: z.array(z.number().int().min(1).max(TOTAL_PLOTS)).max(15).default([]),
  message: z.string().trim().max(1000).default(''),
  budgetRange: z.string().trim().max(60).optional(),
  preferredContact: z.enum(['phone', 'whatsapp', 'email']).default('phone'),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
  // Honeypot spam protection — must remain empty
  website_url: z.string().max(200).optional(),
});

export const siteVisitSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.').max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{8,20}$/, 'Please enter a valid contact phone number.'),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  preferredDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please select a valid preferred date.'),
  preferredTimeSlot: z.string().trim().min(2).max(40),
  visitorsCount: z.number().int().min(1).max(20).default(2),
  plotNumbers: z.array(z.number().int().min(1).max(TOTAL_PLOTS)).max(15).default([]),
  pickupCity: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(800).default(''),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
  website_url: z.string().max(200).optional(),
});

export const passwordSchema = z.object({
  password: z
    .string()
    .min(10, 'Administrator password must be at least 10 characters.')
    .max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: z
    .string()
    .min(10, 'New password must be at least 10 characters.')
    .max(128),
});

export const patchPlotSchema = z.object({
  status: plotStatusSchema.optional(),
  colorKey: plotColorKeySchema.optional(),
  pricePerSqYd: z.number().min(0).max(1_000_000).nullable().optional(),
  dimensionsLabel: z.string().trim().max(80).optional(),
  isPremium: z.boolean().optional(),
  privateNotes: z.string().trim().max(1000).optional(),
  // Optional optimistic locking token — strongly recommended for concurrent admin editors
  rowVersion: z.number().int().min(1).optional(),
});

export const bulkPlotSchema = z.object({
  plotNumbers: z.array(z.number().int().min(1).max(TOTAL_PLOTS)).min(1).max(TOTAL_PLOTS),
  status: plotStatusSchema.optional(),
  colorKey: plotColorKeySchema.optional(),
  pricePerSqYd: z.number().min(0).max(1_000_000).nullable().optional(),
});

export const patchEnquirySchema = z.object({
  followUpStatus: z.enum(['new', 'contacted', 'qualified', 'scheduled', 'closed']).optional(),
  isHotLead: z.boolean().optional(),
  adminNotes: z.string().trim().max(1000).optional(),
});

export const patchVisitSchema = z.object({
  status: z.enum(['requested', 'confirmed', 'completed', 'cancelled']).optional(),
  notes: z.string().trim().max(800).optional(),
});

export const settingsSchema = z.object({
  pricingVisible: z.boolean().optional(),
  whatsappNumber: z.string().trim().max(24).optional(),
  contactPhone: z.string().trim().max(24).optional(),
  contactEmail: z.string().trim().email().max(160).optional(),
  reraRegistrationNo: z.string().trim().max(120).optional(),
  reraNote: z.string().trim().max(1200).optional(),
  plotColors: z
    .array(
      z.object({
        key: plotColorKeySchema,
        label: z.string().trim().min(1).max(48),
        hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code.'),
        description: z.string().trim().max(160),
      })
    )
    .length(10)
    .optional(),
});

export function sanitizePlainText(input: string, maxLen = 1000): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}
