import { cache } from "react";
import { redirect } from "next/navigation";
import { getCurrentSessionState } from "./session";

// Shared only within a server render. Never persist a key or session across requests here.
export const requireWorkspace = cache(async () => {
  const session = await getCurrentSessionState(true);
  if (session.state === "uninitialized") redirect("/setup");
  if (session.state === "locked") redirect("/login?reason=locked");
  if (session.state !== "active") redirect("/login");
  return session.context;
});
