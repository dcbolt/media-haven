type Bucket = { count: number; resetAt: number };

const SESSION_MAX = 40;
const SESSION_WINDOW_MS = 60_000;
const IP_MAX = 80;
const IP_WINDOW_MS = 60_000;
const DEVICE_DESTRUCTIVE_MIN_MS = 15_000;

const bySession = new Map<string, Bucket>();
const byIp = new Map<string, Bucket>();
const lastDestructiveByDevice = new Map<string, number>();

function take(
  map: Map<string, Bucket>,
  key: string,
  max: number,
  windowMs: number,
  now: number
): boolean {
  let b = map.get(key);
  if (!b || now >= b.resetAt) {
    b = { count: 0, resetAt: now + windowMs };
    map.set(key, b);
  }
  if (b.count >= max) return false;
  b.count += 1;
  return true;
}

export function resetHostDeviceActionRateLimits(): void {
  bySession.clear();
  byIp.clear();
  lastDestructiveByDevice.clear();
}

export type RateLimitInput = {
  sessionKey: string;
  ip: string;
  deviceId: string;
  destructive: boolean;
  now?: number;
};

export function checkHostDeviceActionRateLimit(
  input: RateLimitInput
): { ok: true } | { ok: false; reason: "session" | "ip" | "device" } {
  const now = input.now ?? Date.now();
  if (!take(bySession, input.sessionKey, SESSION_MAX, SESSION_WINDOW_MS, now)) {
    return { ok: false, reason: "session" };
  }
  if (!take(byIp, input.ip, IP_MAX, IP_WINDOW_MS, now)) {
    return { ok: false, reason: "ip" };
  }
  if (input.destructive) {
    const last = lastDestructiveByDevice.get(input.deviceId) ?? 0;
    if (now - last < DEVICE_DESTRUCTIVE_MIN_MS) {
      return { ok: false, reason: "device" };
    }
    lastDestructiveByDevice.set(input.deviceId, now);
  }
  return { ok: true };
}