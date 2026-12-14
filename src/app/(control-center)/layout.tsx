import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSessionState } from "@/lib/session";
import { EnterpriseShell } from "@/components/shell/enterprise-shell";

export const dynamic = "force-dynamic";

export default async function ControlCenterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSessionState(true);

  if (session.state === "uninitialized") {
    redirect("/setup");
  }

  if (session.state === "locked") {
    redirect("/login?reason=locked");
  }

  if (session.state !== "active") {
    redirect("/login");
  }

  return (
    <EnterpriseShell
      workspaceName={session.context.vault.workspaceName}
      initialAutoLockMinutes={session.context.vault.autoLockMinutes}
    >
      {children}
    </EnterpriseShell>
  );
}
