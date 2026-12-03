import {
    generateGLB,
    getGeneratedConfiguration,
} from "./glbService.js";
import { getSavedConfiguration } from "./configurationService.js";
import { validateAndResolveConfiguration } from "../validators/configurationValidator.js";

export async function prepareARConfiguration({
    productId,
    accessoryIds = [],
}) {
    const { product, accessories, orderedAccessoryIds } =
        await validateAndResolveConfiguration({ productId, accessoryIds });

    return generateGLB(product, accessories, orderedAccessoryIds);
}

export async function getARConfiguration(id) {
    if (/^[a-f0-9]{64}$/.test(id)) {
        const existing = await getGeneratedConfiguration(id);
        if (existing) {
            return existing;
        }
    }

    const saved = await getSavedConfiguration(id);
    if (saved) {
        return prepareARConfiguration({
            productId: saved.productId,
            accessoryIds: saved.accessoryIds || [],
        });
    }

    return getGeneratedConfiguration(id);
}