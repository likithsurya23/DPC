import { createHash } from "node:crypto";
import {
    prepareARConfiguration,
    startAsyncARPreparation,
    getARPreparationStatus,
    createARSession,
    claimARSession,
    getARConfiguration,
} from "../services/arService.js";
import { envConfig } from "../config/env.js";

function getTokenFingerprint(token) {
    if (typeof token !== "string" || !token) return "missing";
    return createHash("sha256").update(token).digest("hex").slice(0, 12);
}

function isLoopbackAddress(address) {
    if (typeof address !== "string" || !address) return false;
    const normalized = address.trim().toLowerCase().replace(/^\[|\]$/g, "");
    return (
        normalized === "127.0.0.1" ||
        normalized === "::1" ||
        normalized === "::ffff:127.0.0.1"
    );
}

export function extractHostnameFromHostHeader(hostHeader) {
    if (typeof hostHeader !== "string") return "";
    const trimmed = hostHeader.trim().toLowerCase();
    if (!trimmed) return "";

    if (trimmed.startsWith("[")) {
        const endBracket = trimmed.indexOf("]");
        return endBracket !== -1 ? trimmed.slice(1, endBracket) : "";
    }

    if (trimmed === "::1") {
        return "::1";
    }

    const colonIndex = trimmed.indexOf(":");
    return colonIndex !== -1 ? trimmed.slice(0, colonIndex) : trimmed;
}

export function isLoopbackHostHeader(hostHeader) {
    const hostname = extractHostnameFromHostHeader(hostHeader);
    return (
        hostname === "localhost" ||
        hostname === "127.0.0.1" ||
        hostname === "::1"
    );
}

export function isSecureARTransport(req) {
    if (envConfig.requireHttps === false) {
        return true;
    }

    // Rely on Express's trust-proxy evaluation instead of reading X-Forwarded-Proto directly.
    const isHttps =
        Boolean(req.secure) ||
        String(req.protocol || "").toLowerCase() === "https";

    if (isHttps) {
        return true;
    }

    if (envConfig.requireHttps === true) {
        return false;
    }

    // Only allow HTTP exception when local-dev mode is explicitly enabled AND
    // the connection is both accepted on and originating from a loopback socket.
    if (!envConfig.allowLocalOrigins) {
        return false;
    }

    return (
        isLoopbackAddress(req.socket?.localAddress) &&
        isLoopbackAddress(req.socket?.remoteAddress)
    );
}

function setNoStoreHeaders(res) {
    res.set({
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
    });
}

function sendARSessionError(res, error, token, fallbackMessage) {
    const status = error?.status || 500;
    const tokenFingerprint = getTokenFingerprint(token);
    if (status === 410) {
        console.warn("[AR] Session unavailable:", {
            tokenFingerprint,
            code: error.code || "QR_EXPIRED",
        });
        return res.status(410).json({
            success: false,
            code: error.code || "QR_EXPIRED",
            message: error.message || "This QR code has expired",
        });
    }

    if (status === 400 || status === 403 || status === 404) {
        return res.status(status).json({
            success: false,
            code: error.code || null,
            message: error.message,
        });
    }

    console.error("[AR] Request failed:", {
        tokenFingerprint,
        message: error?.message,
    });

    return res.status(500).json({
        success: false,
        message: fallbackMessage,
    });
}

export async function prepareARAsync(req, res) {
    const { productId, accessoryIds, issueSession } = req.body || {};
    const shouldIssueSession = Boolean(issueSession);

    if (shouldIssueSession && !isSecureARTransport(req)) {
        return res.status(403).json({
            success: false,
            code: "HTTPS_REQUIRED",
            message: "HTTPS is required to issue AR sessions.",
        });
    }

    try {
        const result = await startAsyncARPreparation({
            productId,
            accessoryIds,
            issueSession: shouldIssueSession,
        });

        res.set("Cache-Control", "no-store");
        if (result.status === "ready") {
            return res.status(200).json({
                success: true,
                status: "ready",
                jobId: result.jobId,
                data: result.configuration,
            });
        }

        return res.status(202).json({
            success: true,
            status: "pending",
            jobId: result.jobId,
        });
    } catch (error) {
        return res.status(error.status || 500).json({
            success: false,
            message:
                error.status === 400
                    ? error.message
                    : "Unable to prepare AR configuration.",
        });
    }
}

export function getPrepareStatus(req, res) {
    setNoStoreHeaders(res);
    const { jobId } = req.params;
    const isSecure = isSecureARTransport(req);
    const requireSession = req.query?.session === "1";

    if (requireSession && !isSecure) {
        return res.status(403).json({
            success: false,
            code: "HTTPS_REQUIRED",
            message: "HTTPS is required to issue AR sessions.",
        });
    }

    const job = getARPreparationStatus(jobId, {
        includeSession: isSecure,
        requireSession,
    });

    if (!job) {
        return res.status(404).json({
            success: false,
            message: "AR preparation job not found.",
        });
    }

    if (job.status === "failed") {
        return res.status(500).json({
            success: false,
            status: "failed",
            message: job.message || "Unable to prepare AR configuration.",
        });
    }

    if (job.status === "ready") {
        return res.status(200).json({
            success: true,
            status: "ready",
            data: job.configuration,
        });
    }

    return res.status(200).json({
        success: true,
        status: "pending",
    });
}

export async function prepareAR(req, res) {
    const { productId, accessoryIds } = req.body || {};

    try {
        const configuration =
            await prepareARConfiguration(req.body || {});

        console.info("[AR] Configuration ready:", {
            productId,
            accessoryIds: accessoryIds || [],
            configurationId: configuration.configurationId,
        });

        res.set("Cache-Control", "no-store");
        return res.status(200).json({
            success: true,
            data: configuration,
        });
    } catch (error) {
        console.error("[AR] Configuration preparation failed:", {
            productId,
            accessoryIds: accessoryIds || [],
            status: error.status || 500,
            message: error.message,
        });

        return res.status(error.status || 500).json({
            success: false,

            message: error.status === 400
                ? error.message
                : "Unable to prepare AR configuration.",
        });
    }
}

export async function createSession(req, res) {
    const { configurationId, productId, accessoryIds } = req.body || {};
    setNoStoreHeaders(res);

    if (!isSecureARTransport(req)) {
        return res.status(403).json({
            success: false,
            code: "HTTPS_REQUIRED",
            message: "HTTPS is required to issue AR sessions.",
        });
    }

    try {
        const session = await createARSession({
            configurationId,
            productId,
            accessoryIds,
        });

        console.info("[AR] QR session issued:", {
            configurationId: session.configurationId,
            expiresAt: session.expiresAt,
        });

        return res.status(201).json({
            success: true,
            data: session,
        });
    } catch (error) {
        const status = error.status || 500;
        return res.status(status).json({
            success: false,
            code: error.code || null,
            message:
                status === 400 || status === 404
                    ? error.message
                    : "Unable to create AR QR session.",
        });
    }
}

// Unmetered preview/QR-status retrieval for the originating desktop viewer;
// standalone mobile admission and maxDevices enforcement happen in claimSession.
export async function getAR(req, res) {
    const { configurationId } = req.params;
    setNoStoreHeaders(res);

    if (!isSecureARTransport(req)) {
        return res.status(403).json({
            success: false,
            code: "HTTPS_REQUIRED",
            message: "HTTPS is required to access AR sessions.",
        });
    }

    try {
        const configuration =
            await getARConfiguration(configurationId);

        return res.json({
            success: true,
            data: configuration,
        });
    } catch (error) {
        return sendARSessionError(
            res,
            error,
            configurationId,
            "Unable to retrieve configuration."
        );
    }
}

export async function claimSession(req, res) {
    const { configurationId: token } = req.params;
    setNoStoreHeaders(res);

    if (!isSecureARTransport(req)) {
        return res.status(403).json({
            success: false,
            code: "HTTPS_REQUIRED",
            message: "HTTPS is required for the standalone AR experience.",
        });
    }

    try {
        const { clientId } = req.body || {};
        const configuration = await claimARSession(token, { clientId });

        return res.json({
            success: true,
            data: configuration,
        });
    } catch (error) {
        return sendARSessionError(
            res,
            error,
            token,
            "Unable to start AR session."
        );
    }
}