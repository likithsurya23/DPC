import { randomBytes } from "node:crypto";

import {
    generateGLB,
    getGeneratedConfiguration,
} from "./glbService.js";
import {
    findARSessionByToken,
    saveARSessionRecord,
} from "../repositories/configurationRepository.js";
import { validateAndResolveConfiguration } from "../validators/configurationValidator.js";

const QR_SESSION_TTL_MS = 180 * 1000;

function arError(status, code, message) {
    const error = new Error(message);
    error.status = status;
    error.statusCode = status;
    error.code = code;
    return error;
}

export async function prepareARConfiguration({
    productId,
    accessoryIds = [],
}) {
    const { product, accessories, orderedAccessoryIds } =
        validateAndResolveConfiguration({ productId, accessoryIds });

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
            validateAndResolveConfiguration({ productId, accessoryIds });
        generated = await generateGLB(
            product,
            accessories,
            orderedAccessoryIds
        );
    }

    const token = randomBytes(24).toString("base64url");
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + QR_SESSION_TTL_MS).toISOString();

    await saveARSessionRecord({
        token,
        configurationId: generated.configurationId,
        productId: generated.productId,
        accessoryIds: generated.accessoryIds || orderedAccessoryIdsFallback(accessoryIds),
        createdAt,
        expiresAt,
    });

    return {
        ...generated,
        token,
        expiresAt,
        mobileURL: `/ar/${token}`,
    };
}

function orderedAccessoryIdsFallback(accessoryIds) {
    return Array.isArray(accessoryIds) ? accessoryIds : [];
}

export async function getARConfiguration(token) {
    const session = await findARSessionByToken(token);

    if (!session) {
        throw arError(404, "INVALID_AR_LINK", "Invalid AR link");
    }

    const expiresAtMs = new Date(session.expiresAt).getTime();
    if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs) {
        throw arError(410, "QR_EXPIRED", "This QR code has expired");
    }

    let generated = await getGeneratedConfiguration(session.configurationId);

    if (!generated) {
        const { product, accessories, orderedAccessoryIds } =
            validateAndResolveConfiguration({
                productId: session.productId,
                accessoryIds: session.accessoryIds || [],
            });
        generated = await generateGLB(
            product,
            accessories,
            orderedAccessoryIds
        );
    }

    return {
        ...generated,
        token: session.token,
        expiresAt: session.expiresAt,
        mobileURL: `/ar/${session.token}`,
    };
}