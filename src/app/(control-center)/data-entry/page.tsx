import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { dataEntries } from "@/db/schema";
import { ModulePlaceholder } from "@/components/shell/module-placeholder";

export const dynamic = "force-dynamic";

export default async function DataEntryPage() {
  const db = getDb();
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(dataEntries);

  return (
    <ModulePlaceholder
      title="Data Entry"
      description="Store structured operational records, server topologies, SOPs, and confidential encrypted payloads."
      tableName="data_entries"
      encryptedFields={["payload_enc", "custom_fields.value_enc"]}
      recordCount={Number(rows[0]?.count ?? 0)}
    />
  );
}
