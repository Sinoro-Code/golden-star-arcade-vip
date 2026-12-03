import { demoBootstrap, demoClaimPrize, demoLogin } from "./demoBackend";
import type { BootstrapPayload, Member, MemberPrize } from "./types";

const TOKEN_KEY = "gs_auth_token";
const SNAPSHOT_KEY = "gs_bootstrap_snapshot_v1";
const ETAG_KEY = "gs_bootstrap_etag_v1";
const MODE_KEY = "gs_conn_mode_v1";
const SERVER_URL_KEY = "gs_api_base";

export type ConnectionMode = "demo" | "server";

// Detect whether running inside Tauri v2 native shell (Android/iOS/Windows/macOS)
export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function getConnectionMode(): ConnectionMode {
  const saved = localStorage.getItem(MODE_KEY);
  if (saved === "demo" || saved === "server") return saved;
  // Default to built-in offline demo mode inside native APK/IPA so mobile testing works out of the box
  return isTauriRuntime() ? "demo" : "server";
}

export function getServerUrl(): string {
  return (localStorage.getItem(SERVER_URL_KEY) || "").trim();
}

export function setConnectionConfig(mode: ConnectionMode, serverUrl?: string): void {
  localStorage.setItem(MODE_KEY, mode);
  if (typeof serverUrl === "string") {
    const cleaned = serverUrl.trim().replace(/\/+$/, "");
    if (cleaned) {
      localStorage.setItem(SERVER_URL_KEY, cleaned);
    } else {
      localStorage.removeItem(SERVER_URL_KEY);
    }
  }
  clearSession();
}

export function getApiBase(): string {
  const custom = getServerUrl();
  if (custom) return custom;
  if (isTauriRuntime()) {
    return "http://127.0.0.1:8787";
  }
  return "";
}

export function resolveMediaUrl(url: string): string {
  if (!url) return "";
  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("data:") ||
    url.startsWith("./")
  ) {
    return url;
  }
  if (getConnectionMode() === "demo") {
    return `.${url}`;
  }
  return `${getApiBase()}${url}`;
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(SNAPSHOT_KEY);
  localStorage.removeItem(ETAG_KEY);
}

export function loadCachedSnapshot(): BootstrapPayload | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BootstrapPayload;
  } catch {
    return null;
  }
}

export function saveCachedSnapshot(data: BootstrapPayload, etag?: string | null): void {
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(data));
    if (etag) {
      localStorage.setItem(ETAG_KEY, etag);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export interface LoginResponse {
  token: string;
  member: Member;
}

export async function loginApi(
  account: string,
  password: string,
  confirmed18: boolean
): Promise<LoginResponse> {
  if (getConnectionMode() === "demo") {
    return demoLogin(account, password, confirmed18);
  }

  const res = await fetch(`${getApiBase()}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account, password, confirmed18 }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `登入失敗（HTTP ${res.status}）`);
  }
  return data as LoginResponse;
}

export interface BootstrapFetchResult {
  status: "200" | "304";
  latencyMs: number;
  data?: BootstrapPayload;
}

export async function fetchBootstrapApi(
  token: string,
  signal?: AbortSignal
): Promise<BootstrapFetchResult> {
  const start = performance.now();

  if (getConnectionMode() === "demo" || token.startsWith("demo.")) {
    const data = demoBootstrap(token);
    saveCachedSnapshot(data, `W/"demo-v${data.version}"`);
    return {
      status: "200",
      latencyMs: Math.max(1, Math.round(performance.now() - start)),
      data,
    };
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  const savedEtag = localStorage.getItem(ETAG_KEY);
  if (savedEtag) {
    headers["If-None-Match"] = savedEtag;
  }

  const res = await fetch(`${getApiBase()}/api/v1/bootstrap`, {
    method: "GET",
    headers,
    signal,
  });

  const latencyMs = Math.max(1, Math.round(performance.now() - start));

  if (res.status === 304) {
    return { status: "304", latencyMs };
  }
  if (res.status === 401) {
    throw new Error("UNAUTHORIZED");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `同步失敗（HTTP ${res.status}）`);
  }

  const data = (await res.json()) as BootstrapPayload;
  saveCachedSnapshot(data, res.headers.get("ETag"));
  return { status: "200", latencyMs, data };
}

export async function claimPrizeApi(
  token: string,
  prizeId: string
): Promise<{ prize: MemberPrize; version: number }> {
  if (getConnectionMode() === "demo" || token.startsWith("demo.")) {
    return demoClaimPrize(token, prizeId);
  }

  const res = await fetch(
    `${getApiBase()}/api/v1/me/prizes/${encodeURIComponent(prizeId)}/claim`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "核銷失敗");
  }
  return data as { prize: MemberPrize; version: number };
}

export function createSyncStream(
  token: string,
  onSync: (version: number, scope: string) => void,
  onStateChange: (state: "connected" | "disconnected") => void
): EventSource | null {
  if (getConnectionMode() === "demo" || token.startsWith("demo.")) {
    onStateChange("connected");
    return null;
  }
  const url = `${getApiBase()}/api/v1/stream?token=${encodeURIComponent(token)}`;
  const es = new EventSource(url);
  es.onopen = () => onStateChange("connected");
  es.onerror = () => onStateChange("disconnected");
  es.addEventListener("sync", (ev) => {
    try {
      const payload = JSON.parse((ev as MessageEvent).data) as {
        version: number;
        scope: string;
      };
      onSync(payload.version, payload.scope);
    } catch {
      // Ignore malformed SSE frame
    }
  });
  return es;
}
