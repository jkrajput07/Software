import { redirect } from "next/navigation";
import { getCurrentSessionState } from "@/lib/session";
import { SetupWizard } from "@/components/auth/setup-wizard";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const session = await getCurrentSessionState(false);

  if (session.state === "active") {
    redirect("/");
  }
  if (session.state !== "uninitialized") {
    redirect("/login");
  }

  return <SetupWizard />;
}
