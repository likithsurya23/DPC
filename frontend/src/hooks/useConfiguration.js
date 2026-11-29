"use client";

import { useCallback, useMemo } from "react";

import { ACCESSORIES } from "@/config/showroomConfig";
import { useProducts } from "@/hooks/useProducts";
import { useConfigurationStore } from "@/stores/useConfigurationStore";

export function useConfiguration(productId) {
    const configuration = useConfigurationStore();
    const storeToggleAccessory = useConfigurationStore(
        (state) => state.toggleAccessory
    );
    const { products } = useProducts();

    const activeProduct = useMemo(
        () => products.find((item) => item.id === productId),
        [productId, products]
    );

    const availableAccessories = useMemo(() => {
        if (activeProduct?.accessories?.length > 0) {
            return activeProduct.accessories;
        }
        return productId ? ACCESSORIES : [];
    }, [activeProduct, productId]);

    const toggleAccessory = useCallback(
        (accessoryId) =>
            storeToggleAccessory(
                accessoryId,
                availableAccessories,
                activeProduct?.maxAccessories
            ),
        [activeProduct?.maxAccessories, availableAccessories, storeToggleAccessory]
    );

    const selectedAccessoryIds =
        configuration.productId === productId
            ? configuration.selectedAccessories
            : [];

    const selectedAccessoryModels = availableAccessories.filter((accessory) =>
        selectedAccessoryIds.includes(accessory.id)
    );

    return {
        ...configuration,
        toggleAccessory,
        availableAccessories,
        selectedAccessoryIds,
        selectedAccessoryModels,
        accessoryCount: selectedAccessoryModels.length,
    };
}
