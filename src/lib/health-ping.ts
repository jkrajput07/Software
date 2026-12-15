import net from "node:net";

export interface HealthPingResult {
  id: string;
  kind: "website" | "software";
  name: string;
  target: string;
  method: "http" | "tcp";
  online: boolean;
  statusCode: number | null;
  latencyMs: number;
  label: string;
  checkedAt: number;
  error?: string;
}

export async function pingHttp(
  url: string,
  timeoutMs = 3500,
): Promise<{
  online: boolean;
  statusCode: number | null;
  latencyMs: number;
  label: string;
  error?: string;
}> {
  const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  const start = Date.now();
  try {
    const res = await fetch(normalized, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    await res.body?.cancel();
    const latencyMs = Date.now() - start;
    const online = res.status >= 200 && res.status < 500;
    return {
      online,
      statusCode: res.status,
      latencyMs,
      label: online
        ? `Online (${res.status}${res.status === 200 ? " OK" : ""})`
        : `Unreachable (${res.status})`,
    };
  } catch (err) {
    return {
      online: false,
      statusCode: null,
      latencyMs: Date.now() - start,
      label: "Unreachable",
      error: err instanceof Error ? err.message : "Request failed",
    };
  }
}

export async function pingTcp(
  host: string,
  port: number,
  timeoutMs = 2500,
): Promise<{
  online: boolean;
  statusCode: number | null;
  latencyMs: number;
  label: string;
  error?: string;
}> {
  const start = Date.now();
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;

    const finish = (online: boolean, error?: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({
        online,
        statusCode: null,
        latencyMs: Date.now() - start,
        label: online ? `Online (TCP:${port})` : "Unreachable",
        error,
      });
    };

    socket.setTimeout(timeoutMs);
    socket.on("connect", () => finish(true));
    socket.on("timeout", () => finish(false, "TCP timeout"));
    socket.on("error", (err) => finish(false, err.message));
  });
}

export function parseHostPort(raw: string): { host: string; port: number } {
  const cleaned = raw.trim().replace(/^https?:\/\//i, "").split("/")[0];
  const parts = cleaned.split(":");
  const host = parts[0];
  const port = parts[1] ? Number.parseInt(parts[1], 10) : 80;
  return {
    host,
    port: Number.isFinite(port) && port > 0 && port <= 65535 ? port : 80,
  };
}
