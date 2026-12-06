import { envConfig } from "../config/env.js";
import { RedisRespClient } from "./redisClient.js";

const SAFE_AR_TOKEN = /^[a-zA-Z0-9_-]{16,128}$/;
const DEFAULT_EXPIRED_MARKER_TTL_MS = 5 * 60 * 1000;

const CLAIM_SESSION_LUA = `
local key = KEYS[1]
local expiredKey = KEYS[2]
local clientId = ARGV[1]
local fallbackLimit = tonumber(ARGV[2])
local markerTtlMs = tonumber(ARGV[3])
local t = redis.call("TIME")
local nowMs = (tonumber(t[1]) * 1000) + math.floor(tonumber(t[2]) / 1000)
local raw = redis.call("GET", key)
if not raw then
    if redis.call("EXISTS", expiredKey) == 1 then
        return {"expired"}
    end
    return {"not_found"}
end
local pttl = redis.call("PTTL", key)
local session = cjson.decode(raw)
local expiresAtMs = tonumber(session._expiresAtMs or 0)
if (pttl == -2) or (pttl == 0) or (expiresAtMs <= nowMs) then
    redis.call("DEL", key)
    redis.call("SET", expiredKey, "1", "PX", markerTtlMs)
    return {"expired", raw}
end
if clientId == "" then
    return {"client_required", raw}
end
local devices = session.devices or {}
local found = false
for _, id in ipairs(devices) do
    if id == clientId then
        found = true
        break
    end
end
local limit = tonumber(session.maxDevices) or fallbackLimit
if not limit or limit <= 0 then
    limit = fallbackLimit
end
if (not found) and (#devices >= limit) then
    return {"device_limit", raw, tostring(limit)}
end
local newlyAdmitted = "0"
if not found then
    table.insert(devices, clientId)
    newlyAdmitted = "1"
end
session.devices = devices
session.maxDevices = limit
session.lastAccessedAtMs = nowMs
local updated = cjson.encode(session)
local ttlToKeep = math.max(1, expiresAtMs - nowMs)
redis.call("SET", key, updated, "PX", ttlToKeep)
return {"active", updated, newlyAdmitted}
`;

const RELEASE_CLAIM_LUA = `
local key = KEYS[1]
local clientId = ARGV[1]
local t = redis.call("TIME")
local nowMs = (tonumber(t[1]) * 1000) + math.floor(tonumber(t[2]) / 1000)
local raw = redis.call("GET", key)
if not raw then
    return 0
end
local session = cjson.decode(raw)
local expiresAtMs = tonumber(session._expiresAtMs or 0)
if expiresAtMs <= nowMs then
    redis.call("DEL", key)
    return 0
end
local devices = session.devices or {}
local nextDevices = {}
local removed = 0
for _, id in ipairs(devices) do
    if id == clientId then
        removed = 1
    else
        table.insert(nextDevices, id)
    end
end
if removed == 0 then
    return 0
end
session.devices = nextDevices
local updated = cjson.encode(session)
local ttlToKeep = math.max(1, expiresAtMs - nowMs)
redis.call("SET", key, updated, "PX", ttlToKeep)
return 1
`;

let activeSessionCache = null;

export function isValidARToken(token) {
    return typeof token === "string" && SAFE_AR_TOKEN.test(token);
}

function getSessionExpirationMs(session) {
    return new Date(session?.expiresAt).getTime();
}

function isSessionExpiredRecord(session, nowMs = Date.now()) {
    const expiresAtMs = getSessionExpirationMs(session);
    return !Number.isFinite(expiresAtMs) || nowMs >= expiresAtMs;
}

function resolveMaxDevices(session, maxDevicesOverride) {
    const candidate = Number(session?.maxDevices ?? maxDevicesOverride);
    return Number.isFinite(candidate) && candidate > 0 ? candidate : 5;
}

function normalizeClientId(clientId) {
    return typeof clientId === "string" ? clientId.trim().slice(0, 128) : "";
}

function serializeExternalSession(raw) {
    if (!raw || typeof raw !== "object") {
        return null;
    }
    const sanitized = { ...raw };
    delete sanitized._expiresAtMs;
    sanitized.devices = Array.isArray(raw.devices) ? [...raw.devices] : [];
    return sanitized;
}

function serializeCacheRecord(record) {
    const expiresAtMs = getSessionExpirationMs(record);
    if (!Number.isFinite(expiresAtMs)) {
        throw new Error("Invalid AR session expiration timestamp.");
    }
    return {
        ...record,
        devices: Array.isArray(record.devices) ? [...record.devices] : [],
        _expiresAtMs: expiresAtMs,
    };
}

/**
 * In-memory ephemeral session cache with automatic periodic + lazy expiration
 * eviction, intended for local development and single-instance tests.
 */
export class InMemoryARSessionCache {
    constructor({
        cleanupIntervalMs = 30 * 1000,
        expiredMarkerTtlMs = DEFAULT_EXPIRED_MARKER_TTL_MS,
    } = {}) {
        this.provider = "memory";
        this.sessions = new Map();
        this.expiredMarkers = new Map();
        this.expiredMarkerTtlMs =
            Number.isFinite(expiredMarkerTtlMs) && expiredMarkerTtlMs > 0
                ? expiredMarkerTtlMs
                : DEFAULT_EXPIRED_MARKER_TTL_MS;
        this.cleanupIntervalMs =
            Number.isFinite(cleanupIntervalMs) && cleanupIntervalMs > 0
                ? cleanupIntervalMs
                : 30 * 1000;

        this.cleanupTimer = setInterval(() => {
            this.pruneExpired();
        }, this.cleanupIntervalMs);
        this.cleanupTimer.unref?.();
    }

    _markExpired(token, nowMs = Date.now()) {
        this.expiredMarkers.set(token, nowMs + this.expiredMarkerTtlMs);
    }

    pruneExpired(nowMs = Date.now()) {
        let removed = 0;
        for (const [token, session] of this.sessions.entries()) {
            if (isSessionExpiredRecord(session, nowMs)) {
                this.sessions.delete(token);
                this._markExpired(token, nowMs);
                removed += 1;
            }
        }
        for (const [token, markerExpiresAtMs] of this.expiredMarkers.entries()) {
            if (nowMs >= markerExpiresAtMs) {
                this.expiredMarkers.delete(token);
            }
        }
        return removed;
    }

    async save(record) {
        if (!isValidARToken(record?.token)) {
            throw new Error("Invalid AR session token.");
        }

        const nowMs = Date.now();

        const prepared = serializeCacheRecord(record);
        if (prepared._expiresAtMs <= nowMs) {
            throw new Error("AR session expiration must be in the future.");
        }

        this.expiredMarkers.delete(prepared.token);
        this.sessions.set(prepared.token, prepared);
        return serializeExternalSession(prepared);
    }

    async getStatus(token) {
        if (!isValidARToken(token)) {
            return { status: "not_found", session: null };
        }

        const nowMs = Date.now();
        const existing = this.sessions.get(token);
        if (!existing) {
            const markerExpiresAtMs = this.expiredMarkers.get(token);
            if (markerExpiresAtMs && nowMs < markerExpiresAtMs) {
                return { status: "expired", session: null };
            }
            this.expiredMarkers.delete(token);
            return { status: "not_found", session: null };
        }

        if (isSessionExpiredRecord(existing, nowMs)) {
            this.sessions.delete(token);
            this._markExpired(token, nowMs);
            return { status: "expired", session: null };
        }

        return { status: "active", session: serializeExternalSession(existing) };
    }

    async get(token) {
        const res = await this.getStatus(token);
        return res.status === "active" ? res.session : null;
    }

    async claim(token, clientId, { maxDevices = 5 } = {}) {
        if (!isValidARToken(token)) {
            return { status: "not_found" };
        }

        const nowMs = Date.now();
        const existing = this.sessions.get(token);
        if (!existing) {
            const markerExpiresAtMs = this.expiredMarkers.get(token);
            if (markerExpiresAtMs && nowMs < markerExpiresAtMs) {
                return { status: "expired" };
            }
            this.expiredMarkers.delete(token);
            return { status: "not_found" };
        }

        if (isSessionExpiredRecord(existing, nowMs)) {
            this.sessions.delete(token);
            this._markExpired(token, nowMs);
            return {
                status: "expired",
                session: serializeExternalSession(existing),
            };
        }

        const normalizedClientId = normalizeClientId(clientId);
        if (!normalizedClientId) {
            return {
                status: "client_required",
                session: serializeExternalSession(existing),
            };
        }

        const limit = resolveMaxDevices(existing, maxDevices);
        const devices = Array.isArray(existing.devices) ? existing.devices : [];
        const nowIso = new Date().toISOString();

        if (devices.includes(normalizedClientId)) {
            const refreshed = {
                ...existing,
                maxDevices: limit,
                lastAccessedAt: nowIso,
            };
            this.sessions.set(token, refreshed);
            return {
                status: "active",
                newlyAdmitted: false,
                session: serializeExternalSession(refreshed),
            };
        }

        if (devices.length >= limit) {
            return {
                status: "device_limit",
                session: serializeExternalSession(existing),
                maxDevices: limit,
            };
        }

        const updated = {
            ...existing,
            maxDevices: limit,
            devices: [...devices, normalizedClientId],
            lastAccessedAt: nowIso,
        };
        this.sessions.set(token, updated);
        return {
            status: "active",
            newlyAdmitted: true,
            session: serializeExternalSession(updated),
        };
    }

    async release(token, clientId) {
        const normalizedClientId = normalizeClientId(clientId);
        if (!isValidARToken(token) || !normalizedClientId) return false;
        const existing = this.sessions.get(token);
        if (!existing) return false;
        const devices = Array.isArray(existing.devices) ? existing.devices : [];
        if (!devices.includes(normalizedClientId)) return false;
        this.sessions.set(token, {
            ...existing,
            devices: devices.filter((id) => id !== normalizedClientId),
        });
        return true;
    }

    async close() {
        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
            this.cleanupTimer = null;
        }
        this.sessions.clear();
        this.expiredMarkers.clear();
    }
}

/**
 * Shared Redis / AWS ElastiCache TTL cache with millisecond expiration and
 * atomic Lua-script device limit enforcement + idempotent claims.
 */
export class RedisARSessionCache {
    constructor({
        url,
        keyPrefix = "dpc:ar:session:",
        connectTimeoutMs = 5000,
        commandTimeoutMs = 5000,
        rejectUnauthorized = true,
        expiredMarkerTtlMs = DEFAULT_EXPIRED_MARKER_TTL_MS,
        client = null,
    } = {}) {
        if (!client && !url) {
            throw new Error(
                "AR_SESSION_CACHE_URL (or REDIS_URL) must be configured when AR_SESSION_CACHE_PROVIDER is set to redis."
            );
        }

        this.provider = "redis";
        this.keyPrefix = keyPrefix || "dpc:ar:session:";
        this.expiredMarkerTtlMs =
            Number.isFinite(expiredMarkerTtlMs) && expiredMarkerTtlMs > 0
                ? expiredMarkerTtlMs
                : DEFAULT_EXPIRED_MARKER_TTL_MS;
        this.client =
            client ||
            new RedisRespClient(url, {
                connectTimeoutMs,
                commandTimeoutMs,
                rejectUnauthorized,
            });
    }

    _buildKey(token) {
        return `${this.keyPrefix}${token}`;
    }

    _buildExpiredKey(token) {
        return `${this.keyPrefix}expired:${token}`;
    }

    async save(record) {
        if (!isValidARToken(record?.token)) {
            throw new Error("Invalid AR session token.");
        }

        const nowMs = Date.now();
        const prepared = serializeCacheRecord(record);
        const ttlMs = prepared._expiresAtMs - nowMs;
        if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
            throw new Error("AR session expiration must be in the future.");
        }

        const setResult = await this.client.command(
            "SET",
            this._buildKey(prepared.token),
            JSON.stringify(prepared),
            "PX",
            String(Math.ceil(ttlMs)),
            "NX"
        );
        if (setResult !== "OK") {
            throw new Error("Failed to store AR session token in Redis cache.");
        }

        return serializeExternalSession(prepared);
    }

    async getStatus(token) {
        if (!isValidARToken(token)) {
            return { status: "not_found", session: null };
        }

        const key = this._buildKey(token);
        const raw = await this.client.command("GET", key);
        if (!raw) {
            const expiredMarker = await this.client.command(
                "GET",
                this._buildExpiredKey(token)
            );
            return {
                status: expiredMarker ? "expired" : "not_found",
                session: null,
            };
        }

        const parsed = JSON.parse(raw);
        if (isSessionExpiredRecord(parsed)) {
            await this.client.command("DEL", key).catch(() => {});
            await this.client
                .command(
                    "SET",
                    this._buildExpiredKey(token),
                    "1",
                    "PX",
                    String(this.expiredMarkerTtlMs)
                )
                .catch(() => {});
            return { status: "expired", session: null };
        }

        return { status: "active", session: serializeExternalSession(parsed) };
    }

    async get(token) {
        const res = await this.getStatus(token);
        return res.status === "active" ? res.session : null;
    }

    async claim(token, clientId, { maxDevices = 5 } = {}) {
        if (!isValidARToken(token)) {
            return { status: "not_found" };
        }

        const normalizedClientId = normalizeClientId(clientId);
        const limit = resolveMaxDevices(null, maxDevices);

        const result = await this.client.command(
            "EVAL",
            CLAIM_SESSION_LUA,
            "2",
            this._buildKey(token),
            this._buildExpiredKey(token),
            normalizedClientId,
            String(limit),
            String(this.expiredMarkerTtlMs)
        );

        const [status, rawSession, extra] = Array.isArray(result)
            ? result
            : ["not_found"];

        const session = rawSession
            ? serializeExternalSession(JSON.parse(rawSession))
            : null;

        if (status === "device_limit") {
            return {
                status,
                session,
                maxDevices: Number(extra) || limit,
            };
        }

        if (status === "active") {
            return {
                status,
                newlyAdmitted: extra === "1",
                session,
            };
        }

        return session ? { status, session } : { status };
    }

    async release(token, clientId) {
        const normalizedClientId = normalizeClientId(clientId);
        if (!isValidARToken(token) || !normalizedClientId) return false;
        const removed = await this.client.command(
            "EVAL",
            RELEASE_CLAIM_LUA,
            "1",
            this._buildKey(token),
            normalizedClientId
        );
        return Number(removed) === 1;
    }

    async close() {
        await this.client.close();
    }
}

export function createARSessionCache({
    provider = envConfig.arSessionCacheProvider,
    url = envConfig.arSessionCacheUrl,
    keyPrefix = envConfig.arSessionCacheKeyPrefix,
    cleanupIntervalMs = envConfig.arSessionCacheCleanupIntervalMs,
    connectTimeoutMs = envConfig.arSessionCacheConnectTimeoutMs,
    commandTimeoutMs = envConfig.arSessionCacheCommandTimeoutMs,
    rejectUnauthorized = envConfig.arSessionCacheTlsRejectUnauthorized,
} = {}) {
    const resolvedProvider = (provider || (url ? "redis" : "memory"))
        .trim()
        .toLowerCase();

    if (resolvedProvider === "redis") {
        return new RedisARSessionCache({
            url,
            keyPrefix,
            connectTimeoutMs,
            commandTimeoutMs,
            rejectUnauthorized,
        });
    }

    if (resolvedProvider === "memory") {
        return new InMemoryARSessionCache({ cleanupIntervalMs });
    }

    throw new Error(
        `Unsupported AR_SESSION_CACHE_PROVIDER "${resolvedProvider}". Expected "memory" or "redis".`
    );
}

export function getARSessionCache() {
    if (!activeSessionCache) {
        activeSessionCache = createARSessionCache();
    }
    return activeSessionCache;
}

export function setARSessionCache(cacheInstance) {
    activeSessionCache = cacheInstance;
}

export async function resetARSessionCache() {
    if (activeSessionCache) {
        const prev = activeSessionCache;
        activeSessionCache = null;
        await prev.close();
    }
}
