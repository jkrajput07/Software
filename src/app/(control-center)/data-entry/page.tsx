import { Suspense } from "react";
import { listDataEntries } from "@/lib/data-entry-service";
import { DataEntryManager } from "@/components/data-entry/data-entry-manager";

export const dynamic = "force-dynamic";

export default async function DataEntryPage() {
  const initialData = await listDataEntries();

  return (
    <Suspense fallback={null}>
      <DataEntryManager initialData={initialData} />
    </Suspense>
  );
}
