import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { passwords } from "@/db/schema";
import { ModulePlaceholder } from "@/components/shell/module-placeholder";

export const dynamic = "force-dynamic";

export default async function PasswordVaultPage() {
  const db = getDb();
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(passwords);

  return (
    <ModulePlaceholder
      title="Password Vault"
      description="Zero-knowledge AES-256-GCM credential vault for logins, API keys, SSH keys, database secrets, and item TOTP seeds."
      tableName="passwords"
      encryptedFields={[
        "username_enc",
        "secret_enc",
        "totp_seed_enc",
        "notes_enc",
        "custom_fields.value_enc",
      ]}
      recordCount={Number(rows[0]?.count ?? 0)}
    />
  );
}
