import { z } from "zod";

export const LICENSE_BILLING_CYCLES = ["monthly", "annual", "one_time", "free"] as const;
export type LicenseBillingCycle = (typeof LICENSE_BILLING_CYCLES)[number];

export const LICENSE_STATUSES = ["active", "expiring_soon", "expired", "revoked"] as const;
export type LicenseStatus = (typeof LICENSE_STATUSES)[number];

export const licenseCreateSchema = z.object({
  name: z.string().trim().min(1, "License name is required").max(160),
  vendor: z.string().trim().max(160).nullable().optional(),
  licenseKey: z.string().max(4000).nullable().optional(),
  seatsTotal: z.number().int().min(1).default(1),
  seatsUsed: z.number().int().min(0).default(1),
  costCents: z.number().int().min(0).nullable().optional(),
  billingCycle: z.enum(LICENSE_BILLING_CYCLES).default("annual"),
  purchaseDate: z.string().trim().max(40).nullable().optional(),
  expiresAt: z.number().int().nullable().optional(),
  status: z.enum(LICENSE_STATUSES).default("active"),
  paymentAccount: z.string().trim().max(200).nullable().optional(),
  vendorSupport: z.string().trim().max(300).nullable().optional(),
  notes: z.string().trim().max(3000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).default([]),
});

export type LicenseCreateInput = z.infer<typeof licenseCreateSchema>;

export interface LicenseDTO {
  id: string;
  name: string;
  vendor: string | null;
  licenseKey: string | null;
  seatsTotal: number;
  seatsUsed: number;
  costCents: number | null;
  billingCycle: LicenseBillingCycle;
  purchaseDate: string | null;
  expiresAt: number | null;
  status: LicenseStatus;
  paymentAccount: string | null;
  vendorSupport: string | null;
  notes: string | null;
  daysUntilRenewal: number | null;
  renewalAlert: "ok" | "soon" | "expired";
  tags: string[];
  createdAt: number;
  updatedAt: number;
}
