import dns from "node:dns/promises";
import net from "node:net";

function isBlockedIp(ip: string): boolean {
  if (process.env.OPSVAULT_ALLOW_PRIVATE_HEALTH_PING === "true") {
    return false;
  }
  const normalized = ip.toLowerCase().replace(/^::ffff:/, "");
  if (net.isIPv4(normalized)) {
    const [a, b] = normalized.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ULA
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) return true; // link-local
    if (normalized.startsWith("ff")) return true; // multicast
    return false;
  }
  return true;
}

async function assertSafeTargetHost(hostname: string): Promise<string | null> {
  const cleanHost = hostname.trim().replace(/^\[|\]$/g, "");
  if (!cleanHost) return "Empty target host";
  if (net.isIP(cleanHost)) {
    return isBlockedIp(cleanHost) ? "Blocked private or loopback IP" : null;
  }
  if (cleanHost.toLowerCase() === "localhost" || cleanHost.toLowerCase().endsWith(".localhost")) {
    return process.env.OPSVAULT_ALLOW_PRIVATE_HEALTH_PING === "true" ? null : "Blocked loopback hostname";
  }
  try {
    const records = await dns.lookup(cleanHost, { all: true });
    if (!records.length) return "DNS resolution failed";
    for (const rec of records) {
      if (isBlockedIp(rec.address)) {
        return "Blocked private or internal IP resolution";
      }
    }
    return null;
  } catch {
    return "DNS resolution failed";
  }
}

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
    const parsed = new URL(normalized);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { online: false, statusCode: null, latencyMs: 0, label: "Blocked", error: "Unsupported protocol" };
    }
    const blockReason = await assertSafeTargetHost(parsed.hostname);
    if (blockReason) {
      return { online: false, statusCode: null, latencyMs: Date.now() - start, label: "Blocked", error: blockReason };
    }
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
  const blockReason = await assertSafeTargetHost(host);
  if (blockReason) {
    return { online: false, statusCode: null, latencyMs: Date.now() - start, label: "Blocked", error: blockReason };
  }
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
