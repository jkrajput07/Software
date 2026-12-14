import { Suspense } from "react";
import { listPasswords } from "@/lib/password-service";
import { PasswordVaultManager } from "@/components/passwords/password-vault-manager";

export const dynamic = "force-dynamic";

export default async function PasswordVaultPage() {
  const initialData = await listPasswords();

  return (
    <Suspense fallback={null}>
      <PasswordVaultManager initialData={initialData} />
    </Suspense>
  );
}
