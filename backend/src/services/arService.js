import { createHash, randomBytes } from "node:crypto";

import {
    generateGLB,
    getGeneratedConfiguration,
} from "./glbService.js";
import { getARSessionCache } from "../cache/arSessionCache.js";
import { envConfig } from "../config/env.js";
import { validateAndResolveConfiguration } from "../validators/configurationValidator.js";

function getARSessionTtlMs() {
    const configured = Number(envConfig.arSessionTtlMs);
    return Number.isFinite(configured) && configured > 0
        ? configured
        : 180 * 1000;
}

function getARSessionMaxDevices() {
    const configured = Number(envConfig.arSessionMaxDevices);
    return Number.isFinite(configured) && configured > 0 ? configured : 5;
}

function buildMobileSessionURL(token) {
    return `${envConfig.arLiveRoute}/${encodeURIComponent(token)}`;
}

function arError(status, code, message) {
    const error = new Error(message);
    error.status = status;
    error.statusCode = status;
    error.code = code;
    return error;
}

function assertSessionActive(session) {
    if (!session) {
        throw arError(404, "INVALID_AR_LINK", "Invalid AR link");
    }

    const expiresAtMs = new Date(session.expiresAt).getTime();
    if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs) {
        throw arError(
            410,
            "QR_EXPIRED",
            "Please scan a newly generated QR code from your configured product to start another AR experience."
        );
    }
}

async function resolveSessionAssets(session) {
    let generated = await getGeneratedConfiguration(session.configurationId);

    if (!generated) {
        const { product, accessories, orderedAccessoryIds } =
            await validateAndResolveConfiguration({
                productId: session.productId,
                accessoryIds: session.accessoryIds || [],
            });
        generated = await generateGLB(
            product,
            accessories,
            orderedAccessoryIds
        );
    }

    const maxDevices =
        Number(session.maxDevices) > 0
            ? Number(session.maxDevices)
            : getARSessionMaxDevices();
    const activeDeviceCount = Array.isArray(session.devices)
        ? session.devices.length
        : 0;

    return {
        ...generated,
        token: session.token,
        expiresAt: session.expiresAt,
        serverTime: new Date().toISOString(),
        maxDevices,
        activeDeviceCount,
        mobileURL: buildMobileSessionURL(session.token),
    };
}

const AR_JOB_TTL_MS = 10 * 60 * 1000;
const arPreparationJobs = new Map();

function pruneExpiredJobs() {
    const now = Date.now();
    for (const [jobId, job] of arPreparationJobs.entries()) {
        if (now - job.updatedAt > AR_JOB_TTL_MS) {
            arPreparationJobs.delete(jobId);
        }
    }
}

async function issueSessionForGenerated(generated, { productId = "", accessoryIds = [] } = {}) {
    const token = randomBytes(24).toString("base64url");
    const nowMs = Date.now();
    const createdAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + getARSessionTtlMs()).toISOString();
    const maxDevices = getARSessionMaxDevices();

    const resolvedProductId = generated.productId || productId || "";
    const resolvedAccessoryIds = Array.isArray(generated.accessoryIds)
        ? [...generated.accessoryIds]
        : orderedAccessoryIdsFallback(accessoryIds);

    await getARSessionCache().save({
        token,
        configurationId: generated.configurationId,
        productId: resolvedProductId,
        accessoryIds: resolvedAccessoryIds,
        createdAt,
        expiresAt,
        maxDevices,
        devices: [],
    });

    return {
        ...generated,
        productId: resolvedProductId,
        accessoryIds: resolvedAccessoryIds,
        token,
        expiresAt,
        serverTime: new Date().toISOString(),
        maxDevices,
        activeDeviceCount: 0,
        mobileURL: buildMobileSessionURL(token),
    };
}

export async function startAsyncARPreparation({
    productId,
    accessoryIds = [],
    issueSession = false,
} = {}) {
    pruneExpiredJobs();

    const { product, accessories, orderedAccessoryIds } =
        await validateAndResolveConfiguration({ productId, accessoryIds });

    const jobId = createHash("sha256")
        .update(JSON.stringify({ productId: product.id, orderedAccessoryIds }))
        .digest("hex")
        .slice(0, 32);

    const existingJob = arPreparationJobs.get(jobId);
    if (existingJob?.status === "ready" && existingJob.configuration) {
        existingJob.updatedAt = Date.now();
        const configuration = issueSession
            ? await issueSessionForGenerated(existingJob.configuration, {
                  productId: product.id,
                  accessoryIds: orderedAccessoryIds,
              })
            : existingJob.configuration;
        return { status: "ready", jobId, configuration };
    }
    if (existingJob?.status === "pending") {
        existingJob.updatedAt = Date.now();
        if (issueSession) {
            existingJob.issueSession = true;
        }
        return { status: "pending", jobId };
    }

    const job = {
        status: "pending",
        configuration: null,
        sessionData: null,
        issueSession: Boolean(issueSession),
        productId: product.id,
        orderedAccessoryIds,
        message: "",
        updatedAt: Date.now(),
    };
    arPreparationJobs.set(jobId, job);

    generateGLB(product, accessories, orderedAccessoryIds)
        .then(async (configuration) => {
            const currentJob = arPreparationJobs.get(jobId);
            const shouldIssue = currentJob?.issueSession || issueSession;
            let sessionData = null;
            let sessionError = "";

            if (shouldIssue) {
                try {
                    sessionData = await issueSessionForGenerated(configuration, {
                        productId: product.id,
                        accessoryIds: orderedAccessoryIds,
                    });
                } catch (err) {
                    console.error("[AR] Async session issuance failed:", err);
                    sessionError = "Unable to create AR QR session.";
                }
            }

            arPreparationJobs.set(jobId, {
                status: "ready",
                configuration,
                sessionData,
                sessionError,
                issueSession: shouldIssue,
                productId: product.id,
                orderedAccessoryIds,
                message: "",
                updatedAt: Date.now(),
            });
        })
        .catch((error) => {
            console.error("[AR] Async preparation failed:", error);
            arPreparationJobs.set(jobId, {
                status: "failed",
                configuration: null,
                sessionData: null,
                sessionError: "",
                message: "Unable to prepare AR configuration.",
                updatedAt: Date.now(),
            });
        });

    return { status: "pending", jobId };
}

export function getARPreparationStatus(
    jobId,
    { includeSession = false, requireSession = false } = {}
) {
    pruneExpiredJobs();
    if (typeof jobId !== "string" || !/^[a-f0-9]{16,64}$/.test(jobId)) {
        return null;
    }
    const job = arPreparationJobs.get(jobId) || null;
    if (!job) return null;
    if (job.status === "ready") {
        if (requireSession && job.sessionError) {
            return {
                ...job,
                status: "failed",
                configuration: null,
                message: job.sessionError,
            };
        }

        if (includeSession && job.sessionData) {
            return {
                ...job,
                configuration: {
                    ...job.sessionData,
                    serverTime: new Date().toISOString(),
                },
            };
        }

        return {
            ...job,
            configuration: job.configuration,
        };
    }
    return job;
}

export async function prepareARConfiguration({
    productId,
    accessoryIds = [],
}) {
    const { product, accessories, orderedAccessoryIds } =
        await validateAndResolveConfiguration({ productId, accessoryIds });

    return generateGLB(product, accessories, orderedAccessoryIds);
}

export async function createARSession({
    configurationId,
    productId,
    accessoryIds = [],
} = {}) {
    let generated =
        typeof configurationId === "string" && /^[a-f0-9]{64}$/.test(configurationId)
            ? await getGeneratedConfiguration(configurationId)
            : null;

    if (!generated) {
        if (!productId) {
            throw arError(404, "INVALID_AR_LINK", "Invalid AR link");
        }
        const { product, accessories, orderedAccessoryIds } =
            await validateAndResolveConfiguration({ productId, accessoryIds });
        generated = await generateGLB(
            product,
            accessories,
            orderedAccessoryIds
        );
    }

    return issueSessionForGenerated(generated, { productId, accessoryIds });
}

function orderedAccessoryIdsFallback(accessoryIds) {
    return Array.isArray(accessoryIds) ? accessoryIds : [];
}

// Desktop preview retrieval is intentionally unmetered; device admission
// and maxDevices limits are enforced solely through claimARSession.
export async function getARConfiguration(token) {
    const cache = getARSessionCache();
    const lookup = cache.getStatus
        ? await cache.getStatus(token)
        : { status: "active", session: await cache.get(token) };

    if (lookup.status === "expired") {
        throw arError(
            410,
            "QR_EXPIRED",
            "Please scan a newly generated QR code from your configured product to start another AR experience."
        );
    }

    assertSessionActive(lookup.session);
    return resolveSessionAssets(lookup.session);
}

export async function claimARSession(token, { clientId } = {}) {
    const normalizedClientId =
        typeof clientId === "string" ? clientId.trim() : "";

    if (!normalizedClientId || normalizedClientId.length > 128) {
        throw arError(
            400,
            "CLIENT_ID_REQUIRED",
            "A valid mobile device identifier is required."
        );
    }

    const cache = getARSessionCache();
    const maxDevices = getARSessionMaxDevices();
    const result = await cache.claim(token, normalizedClientId, {
        maxDevices,
    });

    if (result.status === "not_found") {
        throw arError(404, "INVALID_AR_LINK", "Invalid AR link");
    }
    if (result.status === "expired") {
        throw arError(
            410,
            "QR_EXPIRED",
            "Please scan a newly generated QR code from your configured product to start another AR experience."
        );
    }
    if (result.status === "client_required") {
        throw arError(
            400,
            "CLIENT_ID_REQUIRED",
            "A valid mobile device identifier is required."
        );
    }
    if (result.status === "device_limit") {
        const limit = result.maxDevices || maxDevices;
        throw arError(
            403,
            "DEVICE_LIMIT_REACHED",
            `This QR session has reached the maximum limit of ${limit} mobile devices.`
        );
    }

    try {
        return await resolveSessionAssets(result.session);
    } catch (error) {
        // Release newly admitted device slot if model resolution/export fails so
        // transient failures never waste one of the 5 device slots.
        if (result.newlyAdmitted && typeof cache.release === "function") {
            await cache.release(token, normalizedClientId).catch(() => {});
        }
        throw error;
    }
}
