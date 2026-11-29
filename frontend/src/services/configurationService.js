import { apiRequest } from "./api";
import { getConfigurationPageURL } from "@/config/apiConfig";

export async function saveConfiguration(
    productId,
    accessoryIds = []
) {
    const response = await apiRequest("/configurations", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            productId,
            accessoryIds,
        }),
    });

    const configuration = response?.data;

    if (!configuration?.configurationId) {
        throw new Error(
            "Unable to save configuration."
        );
    }

    return {
        ...configuration,
        shareURL: getConfigurationPageURL(
            configuration.configurationId
        ),
    };
}

export async function getSavedConfiguration(
    configurationId,
    { signal } = {}
) {
    if (!configurationId) {
        throw new Error("Missing configuration ID.");
    }

    const response = await apiRequest(
        `/configurations/${encodeURIComponent(configurationId)}`,
        { signal }
    );

    const configuration = response?.data;

    if (!configuration?.configurationId || !configuration?.productId) {
        throw new Error("Invalid saved configuration response.");
    }

    return configuration;
}