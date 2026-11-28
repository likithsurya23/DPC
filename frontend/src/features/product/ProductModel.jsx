"use client";

import { Suspense, useDeferredValue } from "react";

import ProductAssembly from "./ProductAssembly";
import { useConfiguration } from "@/hooks/useConfiguration";
import { useConfigurationStore } from "@/stores/useConfigurationStore";

const NO_ACCESSORIES = [];

export default function ProductModel({
    product,
    configurationEnabled = true,
}) {
    const { selectedAccessoryModels } = useConfiguration(product.id);

    const isConfiguring = useConfigurationStore(
        (state) =>
            state.productId === product.id && state.isConfiguratorOpen
    );

    const isReviewing = useConfigurationStore(
        (state) =>
            state.productId === product.id && state.isSummaryOpen
    );

    const deferredAccessories = useDeferredValue(
        selectedAccessoryModels ?? NO_ACCESSORIES
    );

    return (
        <Suspense fallback={null}>
            <ProductAssembly
                product={product}
                accessories={
                    configurationEnabled
                        ? deferredAccessories
                        : NO_ACCESSORIES
                }
                isConfiguring={configurationEnabled && isConfiguring}
                isReviewing={isReviewing}
            />
        </Suspense>
    );
}