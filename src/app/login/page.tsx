import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentSessionState } from "@/lib/session";
import { LoginForm } from "@/components/auth/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getCurrentSessionState(false);

  if (session.state === "uninitialized") {
    redirect("/setup");
  }
  if (session.state === "active") {
    redirect("/");
  }

  return (
    <Suspense fallback={null}>
      <LoginForm
        workspaceName={session.vault.workspaceName}
        initialPendingMfa={session.state === "pending_mfa"}
      />
    </Suspense>
  );
}
