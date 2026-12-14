import { Suspense } from "react";
import { listWebsites } from "@/lib/websites-service";
import { WebsitesManager } from "@/components/websites/websites-manager";

export const dynamic = "force-dynamic";

export default async function WebsitesPage() {
  const initialData = await listWebsites();

  return (
    <Suspense fallback={null}>
      <WebsitesManager initialData={initialData} />
    </Suspense>
  );
}
