import {
    prepareARConfiguration,
    createARSession,
    getARConfiguration,
} from "../services/arService.js";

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

    res.set({
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
    });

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

export async function getAR(req, res) {
    const { configurationId } = req.params;

    res.set({
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
    });

    try {
        const configuration =
            await getARConfiguration(configurationId);

        return res.json({
            success: true,
            data: configuration,
        });
    } catch (error) {
        if (error.status === 410) {
            console.warn("[AR] QR session expired:", {
                token: configurationId,
            });
            return res.status(410).json({
                success: false,
                code: error.code || "QR_EXPIRED",
                message: "This QR code has expired",
            });
        }

        if (error.status === 404) {
            console.warn("[AR] Invalid AR link:", {
                token: configurationId,
            });
            return res.status(404).json({
                success: false,
                code: error.code || "INVALID_AR_LINK",
                message: "Invalid AR link",
            });
        }

        console.error("[AR] Configuration retrieval failed:", {
            configurationId,
            message: error.message,
        });

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve configuration.",
        });
    }
}