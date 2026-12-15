import crypto from "node:crypto";
import { getDb } from "@/db";
import { passwords } from "@/db/schema";
import { decryptField } from "./vault-helpers";

export type PasswordStrengthLevel = "weak" | "fair" | "strong";
export type RotationStatus = "ok" | "due_90" | "overdue_180";

export interface PasswordStrengthResult {
  score: number; // 0-100
  level: PasswordStrengthLevel;
  reasons: string[];
}

export interface PasswordHealthItem {
  id: string;
  title: string;
  category: string;
  strength: PasswordStrengthLevel;
  score: number;
  isDuplicate: boolean;
  rotationStatus: RotationStatus;
  ageDays: number;
}

export interface PasswordHealthReport {
  total: number;
  overallScore: number;
  weakCount: number;
  fairCount: number;
  strongCount: number;
  duplicateGroupsCount: number;
  duplicateItemsCount: number;
  rotationDue90Count: number;
  rotationOverdue180Count: number;
  items: PasswordHealthItem[];
}

const COMMON_WEAK = new Set([
  "password",
  "123456",
  "12345678",
  "qwerty",
  "admin",
  "admin123",
  "letmein",
  "welcome",
  "changeme",
  "root",
]);

export function evaluatePasswordStrength(secret: string): PasswordStrengthResult {
  const reasons: string[] = [];
  if (!secret) {
    return { score: 0, level: "weak", reasons: ["Empty secret"] };
  }

  let score = 0;
  if (secret.length >= 16) score += 35;
  else if (secret.length >= 12) score += 25;
  else if (secret.length >= 8) score += 15;
  else reasons.push("Shorter than 8 characters");

  const hasLower = /[a-z]/.test(secret);
  const hasUpper = /[A-Z]/.test(secret);
  const hasDigit = /\d/.test(secret);
  const hasSymbol = /[^a-zA-Z0-9]/.test(secret);

  const classes = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;
  score += classes * 15;
  if (classes < 3) reasons.push("Use mixed case, digits, and symbols");

  if (COMMON_WEAK.has(secret.toLowerCase())) {
    score = Math.min(score, 15);
    reasons.push("Commonly guessed password");
  }

  if (/(.)\1{3,}/.test(secret)) {
    score = Math.max(0, score - 15);
    reasons.push("Contains repeated characters");
  }

  score = Math.min(100, Math.max(0, score));
  const level: PasswordStrengthLevel =
    score >= 75 ? "strong" : score >= 45 ? "fair" : "weak";

  return { score, level, reasons };
}

export async function analyzePasswordVaultHealth(
  dek: Buffer,
  now = Date.now(),
): Promise<PasswordHealthReport> {
  const db = getDb();
  const rows = await db.select({
    id: passwords.id, title: passwords.title, category: passwords.category,
    secretEnc: passwords.secretEnc, lastRotatedAt: passwords.lastRotatedAt,
    createdAt: passwords.createdAt, updatedAt: passwords.updatedAt,
  }).from(passwords);

  const hashCounts = new Map<string, number>();
  const evaluated = rows.map((row) => {
    const plain =
      decryptField(row.secretEnc, dek, "passwords", row.id, "secretEnc") ?? "";
    const digest = crypto.createHash("sha256").update(plain).digest("hex");
    hashCounts.set(digest, (hashCounts.get(digest) ?? 0) + 1);
    return { row, strength: evaluatePasswordStrength(plain), digest };
  });

  let weakCount = 0;
  let fairCount = 0;
  let strongCount = 0;
  let duplicateItemsCount = 0;
  let rotationDue90Count = 0;
  let rotationOverdue180Count = 0;
  let scoreSum = 0;

  const items: PasswordHealthItem[] = evaluated.map(({ row, strength, digest }) => {
    const isDuplicate = (hashCounts.get(digest) ?? 0) > 1;
    const baseline = row.lastRotatedAt ?? row.updatedAt ?? row.createdAt;
    const ageDays = Math.max(0, Math.floor((now - baseline) / (1000 * 60 * 60 * 24)));
    const rotationStatus: RotationStatus =
      ageDays >= 180 ? "overdue_180" : ageDays >= 90 ? "due_90" : "ok";

    if (strength.level === "weak") weakCount++;
    else if (strength.level === "fair") fairCount++;
    else strongCount++;

    if (isDuplicate) duplicateItemsCount++;
    if (rotationStatus === "overdue_180") rotationOverdue180Count++;
    else if (rotationStatus === "due_90") rotationDue90Count++;

    scoreSum += strength.score;

    return {
      id: row.id,
      title: row.title,
      category: row.category,
      strength: strength.level,
      score: strength.score,
      isDuplicate,
      rotationStatus,
      ageDays,
    };
  });

  const duplicateGroupsCount = Array.from(hashCounts.values()).filter(
    (c) => c > 1,
  ).length;

  const total = rows.length;
  const overallScore = total > 0 ? Math.round(scoreSum / total) : 100;

  return {
    total,
    overallScore,
    weakCount,
    fairCount,
    strongCount,
    duplicateGroupsCount,
    duplicateItemsCount,
    rotationDue90Count,
    rotationOverdue180Count,
    items,
  };
}
