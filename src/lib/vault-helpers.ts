import { decryptSecret, encryptSecret } from "./crypto";

export type VaultEntityTable =
  | "vault_config"
  | "websites"
  | "software"
  | "data_entries"
  | "passwords"
  | "custom_fields"
  | "env_configs"
  | "ssh_vpn_profiles"
  | "licenses"
  | "hardware_assets";

export function buildFieldAad(
  table: VaultEntityTable,
  recordId: string | number,
  fieldName: string,
): string {
  return `${table}:${recordId}:${fieldName}`;
}

export function encryptField(
  plaintext: string | null | undefined,
  dek: Buffer,
  table: VaultEntityTable,
  recordId: string | number,
  fieldName: string,
): string | null {
  if (plaintext === null || plaintext === undefined || plaintext === "") {
    return null;
  }
  return encryptSecret(plaintext, dek, buildFieldAad(table, recordId, fieldName));
}

export function decryptField(
  envelope: string | null | undefined,
  dek: Buffer,
  table: VaultEntityTable,
  recordId: string | number,
  fieldName: string,
): string | null {
  if (!envelope) return null;
  return decryptSecret(envelope, dek, buildFieldAad(table, recordId, fieldName));
}

export function encryptCustomFieldValue(
  value: string | null | undefined,
  isEncrypted: boolean,
  dek: Buffer,
  customFieldId: string,
): { valuePlain: string | null; valueEnc: string | null } {
  if (value === null || value === undefined || value === "") {
    return { valuePlain: null, valueEnc: null };
  }
  if (isEncrypted) {
    return {
      valuePlain: null,
      valueEnc: encryptField(value, dek, "custom_fields", customFieldId, "valueEnc"),
    };
  }
  return { valuePlain: value, valueEnc: null };
}

export function decryptCustomFieldValue(
  row: { id: string; isEncrypted: boolean; valuePlain: string | null; valueEnc: string | null },
  dek: Buffer,
): string | null {
  if (row.isEncrypted) {
    return decryptField(row.valueEnc, dek, "custom_fields", row.id, "valueEnc");
  }
  return row.valuePlain;
}
