import { Redis as UpstashRedis } from "@upstash/redis";
import IoRedis from "ioredis";

export const SEAT_LOCK_TTL_SECONDS = 600; // 10 minutes mandatory lock

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const globalForRedis = globalThis as unknown as {
  __doomsdayMemoryStore?: Map<string, MemoryEntry>;
  __doomsdayIoRedis?: IoRedis;
  __doomsdayUpstash?: UpstashRedis;
};

const memoryStore =
  globalForRedis.__doomsdayMemoryStore ?? new Map<string, MemoryEntry>();
globalForRedis.__doomsdayMemoryStore = memoryStore;

function getUpstash(): UpstashRedis | null {
  if (
    process.env.UPSTASH_REDIS_REST_URL &&
    process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    if (!globalForRedis.__doomsdayUpstash) {
      globalForRedis.__doomsdayUpstash = new UpstashRedis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      });
    }
    return globalForRedis.__doomsdayUpstash;
  }
  return null;
}

function getIoRedis(): IoRedis | null {
  if (process.env.REDIS_URL) {
    if (!globalForRedis.__doomsdayIoRedis) {
      globalForRedis.__doomsdayIoRedis = new IoRedis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 2,
      });
    }
    return globalForRedis.__doomsdayIoRedis;
  }
  return null;
}

function cleanExpiredMemory() {
  const now = Date.now();
  for (const [k, v] of memoryStore.entries()) {
    if (v.expiresAt <= now) {
      memoryStore.delete(k);
    }
  }
}

export async function setIfNotExists(
  key: string,
  value: string,
  ttlSeconds: number
): Promise<boolean> {
  const upstash = getUpstash();
  if (upstash) {
    const res = await upstash.set(key, value, { nx: true, ex: ttlSeconds });
    return res === "OK";
  }

  const ioredis = getIoRedis();
  if (ioredis) {
    const res = await ioredis.set(key, value, "EX", ttlSeconds, "NX");
    return res === "OK";
  }

  cleanExpiredMemory();
  if (memoryStore.has(key)) {
    return false;
  }
  memoryStore.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
  return true;
}

export async function getKey(key: string): Promise<string | null> {
  const upstash = getUpstash();
  if (upstash) {
    const val = await upstash.get<string>(key);
    return val ?? null;
  }

  const ioredis = getIoRedis();
  if (ioredis) {
    return await ioredis.get(key);
  }

  cleanExpiredMemory();
  return memoryStore.get(key)?.value ?? null;
}

export async function deleteKey(key: string): Promise<void> {
  const upstash = getUpstash();
  if (upstash) {
    await upstash.del(key);
    return;
  }

  const ioredis = getIoRedis();
  if (ioredis) {
    await ioredis.del(key);
    return;
  }

  memoryStore.delete(key);
}

export function seatLockKey(showId: string, seatLabel: string) {
  return `seatlock:${showId}:${seatLabel}`;
}

/**
 * Atomically acquires locks for all requested seats.
 * If any seat fails to lock, rolls back all previously acquired locks in this call.
 */
export async function acquireSeatLocks(
  showId: string,
  seatLabels: string[],
  ownerId: string,
  ttlSeconds = SEAT_LOCK_TTL_SECONDS
): Promise<{ ok: boolean; conflictSeat?: string }> {
  const acquired: string[] = [];

  for (const seat of seatLabels) {
    const key = seatLockKey(showId, seat);
    const ok = await setIfNotExists(key, ownerId, ttlSeconds);
    if (!ok) {
      // Check if already owned by same ownerId
      const existing = await getKey(key);
      if (existing === ownerId) {
        acquired.push(seat);
        continue;
      }
      // Rollback any seats we just locked
      for (const prev of acquired) {
        const prevKey = seatLockKey(showId, prev);
        const prevOwner = await getKey(prevKey);
        if (prevOwner === ownerId) {
          await deleteKey(prevKey);
        }
      }
      return { ok: false, conflictSeat: seat };
    }
    acquired.push(seat);
  }

  return { ok: true };
}

export async function releaseSeatLocks(
  showId: string,
  seatLabels: string[],
  ownerId?: string
): Promise<void> {
  for (const seat of seatLabels) {
    const key = seatLockKey(showId, seat);
    if (ownerId) {
      const existing = await getKey(key);
      if (existing && existing !== ownerId) continue;
    }
    await deleteKey(key);
  }
}

/**
 * Sliding-window style rate limiter backed by Redis or in-memory store.
 */
export async function checkRateLimit(
  identifier: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number }> {
  const key = `ratelimit:${identifier}`;
  const upstash = getUpstash();
  if (upstash) {
    const count = await upstash.incr(key);
    if (count === 1) await upstash.expire(key, windowSeconds);
    return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
  }

  const ioredis = getIoRedis();
  if (ioredis) {
    const count = await ioredis.incr(key);
    if (count === 1) await ioredis.expire(key, windowSeconds);
    return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
  }

  cleanExpiredMemory();
  const entry = memoryStore.get(key);
  const current = entry ? parseInt(entry.value, 10) + 1 : 1;
  const expiresAt = entry
    ? entry.expiresAt
    : Date.now() + windowSeconds * 1000;
  memoryStore.set(key, { value: String(current), expiresAt });
  return { allowed: current <= limit, remaining: Math.max(0, limit - current) };
}
