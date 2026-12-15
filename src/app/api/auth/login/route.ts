import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loginWithMasterPassword, setSessionCookie } from "@/lib/session";

const loginSchema = z.object({
  masterPassword: z.string().min(1, "Master password is required"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Master password is required." },
        { status: 400 },
      );
    }

    const result = await loginWithMasterPassword({
      masterPassword: parsed.data.masterPassword,
      userAgent: req.headers.get("user-agent"),
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    await setSessionCookie(result.sessionToken, result.requiresMfa ? 300 : 43200);

    return NextResponse.json({
      ok: true,
      requiresMfa: result.requiresMfa,
      workspaceName: result.workspaceName,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Authentication error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
