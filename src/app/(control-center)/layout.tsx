import React from "react";
import { requireWorkspace } from "@/lib/workspace";
import { EnterpriseShell } from "@/components/shell/enterprise-shell";

export const dynamic = "force-dynamic";

export default async function ControlCenterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { vault } = await requireWorkspace();

  return (
    <EnterpriseShell
      workspaceName={vault.workspaceName}
      initialAutoLockMinutes={vault.autoLockMinutes}
    >
      {children}
    </EnterpriseShell>
  );
}
