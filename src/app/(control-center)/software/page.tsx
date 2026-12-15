import { requireWorkspace } from "@/lib/workspace";
import { Suspense } from "react";
import { listSoftware } from "@/lib/software-service";
import { SoftwareManager } from "@/components/software/software-manager";

export const dynamic = "force-dynamic";

export default async function SoftwarePage() {
  await requireWorkspace();
  const initialData = await listSoftware();

  return (
    <Suspense fallback={null}>
      <SoftwareManager initialData={initialData} />
    </Suspense>
  );
}
