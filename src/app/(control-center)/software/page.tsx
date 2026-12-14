import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { software } from "@/db/schema";
import { ModulePlaceholder } from "@/components/shell/module-placeholder";

export const dynamic = "force-dynamic";

export default async function SoftwarePage() {
  const db = getDb();
  const rows = await db.select({ count: sql<number>`count(*)` }).from(software);

  return (
    <ModulePlaceholder
      title="Software"
      description="Track enterprise software licenses, seat allocations, renewal cycles, vendors, and encrypted license keys."
      tableName="software"
      encryptedFields={["license_key_enc", "notes_enc", "custom_fields.value_enc"]}
      recordCount={Number(rows[0]?.count ?? 0)}
    />
  );
}
