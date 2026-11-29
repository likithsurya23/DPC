import { redactMongoCredentials } from "../repositories/configurationRepository.js";
import {
    createSavedConfiguration,
    getSavedConfiguration,
} from "../services/configurationService.js";

export async function saveConfiguration(req, res) {
    const { productId, accessoryIds } = req.body || {};

    try {
        const configuration = await createSavedConfiguration(req.body || {});

        console.info("[Config] Saved configuration:", {
            productId,
            accessoryIds: accessoryIds || [],
            configurationId: configuration.configurationId,
        });

        return res.status(201).json({
            success: true,
            data: configuration,
        });
    } catch (error) {
        const status = error.statusCode || error.status || 500;
        console.error("[Config] Save configuration failed:", {
            productId,
            accessoryIds: accessoryIds || [],
            status,
            message: redactMongoCredentials(error.message),
        });

        return res.status(status).json({
            success: false,
            message:
                status === 400
                    ? error.message
                    : "Unable to save configuration.",
        });
    }
}

export async function getConfiguration(req, res) {
    const { configurationId } = req.params;

    try {
        const configuration = await getSavedConfiguration(configurationId);

        if (!configuration) {
            return res.status(404).json({
                success: false,
                message: "Saved configuration not found.",
            });
        }

        return res.json({
            success: true,
            data: configuration,
        });
    } catch (error) {
        console.error("[Config] Retrieval failed:", {
            configurationId,
            message: redactMongoCredentials(error.message),
        });

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve saved configuration.",
        });
    }
}
