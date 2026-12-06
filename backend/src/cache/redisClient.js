import net from "node:net";
import tls from "node:tls";

const CRLF = "\r\n";

function encodeRespCommand(args) {
    const chunks = [`*${args.length}${CRLF}`];
    for (const arg of args) {
        const text = arg == null ? "" : String(arg);
        chunks.push(`$${Buffer.byteLength(text, "utf-8")}${CRLF}${text}${CRLF}`);
    }
    return Buffer.from(chunks.join(""), "utf-8");
}

function parseRespValue(buffer, offset = 0) {
    if (offset >= buffer.length) {
        return null;
    }

    const lineEnd = buffer.indexOf(CRLF, offset);
    if (lineEnd === -1) {
        return null;
    }

    const prefix = String.fromCharCode(buffer[offset]);
    const header = buffer.toString("utf-8", offset + 1, lineEnd);

    if (prefix === "+") {
        return { value: header, nextOffset: lineEnd + 2 };
    }

    if (prefix === "-") {
        return { error: new Error(header), nextOffset: lineEnd + 2 };
    }

    if (prefix === ":") {
        return { value: Number.parseInt(header, 10), nextOffset: lineEnd + 2 };
    }

    if (prefix === "$") {
        const length = Number.parseInt(header, 10);
        if (length === -1) {
            return { value: null, nextOffset: lineEnd + 2 };
        }
        const bodyStart = lineEnd + 2;
        const bodyEnd = bodyStart + length;
        if (buffer.length < bodyEnd + 2) {
            return null;
        }
        return {
            value: buffer.toString("utf-8", bodyStart, bodyEnd),
            nextOffset: bodyEnd + 2,
        };
    }

    if (prefix === "*") {
        const count = Number.parseInt(header, 10);
        if (count === -1) {
            return { value: null, nextOffset: lineEnd + 2 };
        }
        const items = [];
        let firstError = null;
        let cursor = lineEnd + 2;
        for (let i = 0; i < count; i += 1) {
            const parsed = parseRespValue(buffer, cursor);
            if (!parsed) {
                return null;
            }
            if (parsed.error && !firstError) {
                firstError = parsed.error;
            } else if (!parsed.error) {
                items.push(parsed.value);
            }
            cursor = parsed.nextOffset;
        }
        if (firstError) {
            return { error: firstError, nextOffset: cursor };
        }
        return { value: items, nextOffset: cursor };
    }

    return {
        error: new Error(`Unsupported RESP type prefix: "${prefix}"`),
        nextOffset: lineEnd + 2,
    };
}

function parseRedisConnectionUrl(rawUrl) {
    let parsed;
    try {
        parsed = new URL(rawUrl);
    } catch {
        throw new Error("Invalid AR_SESSION_CACHE_URL / REDIS_URL format.");
    }

    if (parsed.protocol !== "redis:" && parsed.protocol !== "rediss:") {
        throw new Error(
            `Unsupported Redis cache protocol "${parsed.protocol}". Expected redis: or rediss:.`
        );
    }

    if (!parsed.hostname) {
        throw new Error("Redis cache URL is missing a hostname.");
    }

    const port = parsed.port ? Number.parseInt(parsed.port, 10) : 6379;
    if (!Number.isFinite(port) || port <= 0) {
        throw new Error("Redis cache URL contains an invalid port.");
    }

    const dbPath = parsed.pathname.replace(/^\/+/, "");
    const db = dbPath ? Number.parseInt(dbPath, 10) : 0;

    return {
        useTls: parsed.protocol === "rediss:",
        host: parsed.hostname.replace(/^\[|\]$/g, ""),
        port,
        username: parsed.username ? decodeURIComponent(parsed.username) : "",
        password: parsed.password ? decodeURIComponent(parsed.password) : "",
        db: Number.isFinite(db) && db >= 0 ? db : 0,
    };
}

/**
 * Dependency-free RESP2 Redis client supporting plain TCP (`redis://`) and TLS
 * (`rediss://` for AWS ElastiCache / Valkey) with automatic command pipelining
 * and clean reconnect/shutdown handling.
 */
export class RedisRespClient {
    constructor(
        url,
        {
            connectTimeoutMs = 5000,
            commandTimeoutMs = 5000,
            rejectUnauthorized = true,
        } = {}
    ) {
        this.config = parseRedisConnectionUrl(url);
        this.connectTimeoutMs = connectTimeoutMs;
        this.commandTimeoutMs = commandTimeoutMs;
        this.rejectUnauthorized = rejectUnauthorized;
        this.socket = null;
        this.connectingSocket = null;
        this.connectPromise = null;
        this.buffer = Buffer.alloc(0);
        this.pending = [];
        this.closed = false;
    }

    _rejectAllPending(error) {
        while (this.pending.length > 0) {
            const entry = this.pending.shift();
            if (entry.timer) {
                clearTimeout(entry.timer);
            }
            entry.reject(error);
        }
    }

    _cleanupSocket(error = new Error("Redis cache connection closed.")) {
        const sock = this.socket;
        const connecting = this.connectingSocket;
        this.socket = null;
        this.connectingSocket = null;
        this.connectPromise = null;
        this.buffer = Buffer.alloc(0);
        for (const s of [sock, connecting]) {
            if (s) {
                s.removeAllListeners();
                if (!s.destroyed) {
                    s.destroy();
                }
            }
        }
        this._rejectAllPending(error);
    }

    _onData(chunk) {
        this.buffer = Buffer.concat([this.buffer, chunk]);

        while (this.pending.length > 0) {
            const parsed = parseRespValue(this.buffer, 0);
            if (!parsed) {
                break;
            }
            this.buffer = this.buffer.subarray(parsed.nextOffset);
            const entry = this.pending.shift();
            if (entry.timer) {
                clearTimeout(entry.timer);
            }
            if (parsed.error) {
                entry.reject(parsed.error);
            } else {
                entry.resolve(parsed.value);
            }
        }
    }

    _sendRawCommand(args) {
        return new Promise((resolve, reject) => {
            if (!this.socket || this.socket.destroyed) {
                reject(new Error("Redis cache socket is not connected."));
                return;
            }

            const entry = { resolve, reject, timer: null };
            if (this.commandTimeoutMs > 0) {
                entry.timer = setTimeout(() => {
                    const index = this.pending.indexOf(entry);
                    if (index !== -1) {
                        this.pending.splice(index, 1);
                    }
                    const timeoutErr = new Error("Redis cache command timed out.");
                    this._cleanupSocket(timeoutErr);
                    reject(timeoutErr);
                }, this.commandTimeoutMs);
                entry.timer.unref?.();
            }

            this.pending.push(entry);
            this.socket.write(encodeRespCommand(args));
        });
    }

    async _ensureConnected() {
        if (this.closed) {
            throw new Error("Redis cache client is closed.");
        }

        if (this.connectPromise) {
            return this.connectPromise;
        }

        if (this.socket && !this.socket.destroyed) {
            return;
        }

        this.connectPromise = (async () => {
            await new Promise((resolve, reject) => {
                let settled = false;
                const { host, port, useTls } = this.config;
                const socket = useTls
                    ? tls.connect({
                          host,
                          port,
                          servername: host,
                          rejectUnauthorized: this.rejectUnauthorized,
                      })
                    : net.createConnection({ host, port });

                this.connectingSocket = socket;
                const connectEvent = useTls ? "secureConnect" : "connect";
                const connectTimer =
                    this.connectTimeoutMs > 0
                        ? setTimeout(() => {
                              if (!settled) {
                                  settled = true;
                                  if (this.connectingSocket === socket) {
                                      this.connectingSocket = null;
                                  }
                                  socket.destroy();
                                  reject(
                                      new Error(
                                          "Redis cache connection timed out."
                                      )
                                  );
                              }
                          }, this.connectTimeoutMs)
                        : null;
                connectTimer?.unref?.();

                socket.once(connectEvent, () => {
                    if (settled || this.closed) {
                        if (this.connectingSocket === socket) {
                            this.connectingSocket = null;
                        }
                        if (connectTimer) clearTimeout(connectTimer);
                        socket.destroy();
                        if (!settled) {
                            settled = true;
                            reject(new Error("Redis cache client is closed."));
                        }
                        return;
                    }
                    settled = true;
                    if (connectTimer) clearTimeout(connectTimer);
                    this.connectingSocket = null;
                    this.socket = socket;
                    socket.on("data", (data) => this._onData(data));
                    socket.on("error", (err) => this._cleanupSocket(err));
                    socket.on("close", () => this._cleanupSocket());
                    resolve();
                });

                socket.once("error", (err) => {
                    if (this.connectingSocket === socket) {
                        this.connectingSocket = null;
                    }
                    if (settled) return;
                    settled = true;
                    if (connectTimer) clearTimeout(connectTimer);
                    socket.destroy();
                    reject(err);
                });
            });

            if (this.closed) {
                throw new Error("Redis cache client is closed.");
            }

            if (this.config.password) {
                const authArgs = this.config.username
                    ? ["AUTH", this.config.username, this.config.password]
                    : ["AUTH", this.config.password];
                await this._sendRawCommand(authArgs);
            }

            if (this.config.db > 0) {
                await this._sendRawCommand(["SELECT", String(this.config.db)]);
            }
        })();

        try {
            await this.connectPromise;
        } catch (error) {
            this._cleanupSocket(error);
            throw error;
        } finally {
            this.connectPromise = null;
        }
    }

    async command(...args) {
        await this._ensureConnected();
        return this._sendRawCommand(args);
    }

    async close() {
        this.closed = true;
        const sock = this.socket;
        const connecting = this.connectingSocket;
        this.socket = null;
        this.connectingSocket = null;
        this.connectPromise = null;
        this.buffer = Buffer.alloc(0);
        this._rejectAllPending(new Error("Redis cache client closed."));

        if (connecting && !connecting.destroyed) {
            connecting.destroy();
        }

        if (!sock || sock.destroyed) {
            return;
        }

        await new Promise((resolve) => {
            sock.once("close", resolve);
            sock.end();
            setTimeout(() => {
                if (!sock.destroyed) {
                    sock.destroy();
                }
                resolve();
            }, 250).unref?.();
        });
    }
}
