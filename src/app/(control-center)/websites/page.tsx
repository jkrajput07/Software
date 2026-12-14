import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { websites } from "@/db/schema";
import { ModulePlaceholder } from "@/components/shell/module-placeholder";

export const dynamic = "force-dynamic";

export default async function WebsitesPage() {
  const db = getDb();
  const rows = await db.select({ count: sql<number>`count(*)` }).from(websites);

  return (
    <ModulePlaceholder
      title="Websites"
      description="Manage domains, hosting providers, SSL expirations, admin portals, and encrypted service keys."
      tableName="websites"
      encryptedFields={["notes_enc", "api_key_enc", "custom_fields.value_enc"]}
      recordCount={Number(rows[0]?.count ?? 0)}
    />
  );
}
