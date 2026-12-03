import { create } from "zustand";
import { ACCESSORIES } from "@/config/showroomConfig";

export const useConfigurationStore = create((set) => ({
    productId: null,

    isConfiguratorOpen: false,

    isSummaryOpen: false,

    selectedAccessories: [],

    arNotice: "",

    setARNotice: (message) =>
        set({
            arNotice: message || "",
        }),

    // Initialize configuration
    initializeConfiguration: (productId) =>
        set((state) => {
            if (state.productId === productId) {
                return {
                    isConfiguratorOpen: true,
                    isSummaryOpen: false,
                    arNotice: "",
                };
            }

            return {
                productId,
                selectedAccessories: [],
                isConfiguratorOpen: true,
                isSummaryOpen: false,
                arNotice: "",
            };
        }),

    // Close configurator
    closeConfigurator: () =>
        set({
            isConfiguratorOpen: false,
        }),

    // Open configuration summary
    openSummary: () =>
        set({
            isConfiguratorOpen: false,
            isSummaryOpen: true,
        }),

    // Close configuration summary
    closeSummary: () =>
        set({
            isSummaryOpen: false,
        }),

    // Return to configuration editing
    editConfiguration: () =>
        set({
            isSummaryOpen: false,
            isConfiguratorOpen: true,
            arNotice: "",
        }),

    // Select or deselect accessories using backend-provided compatibility rules
    toggleAccessory: (
        accessoryId,
        availableAccessories = ACCESSORIES,
        maxAccessories
    ) =>
        set((state) => {
            const catalog =
                Array.isArray(availableAccessories) &&
                availableAccessories.length > 0
                    ? availableAccessories
                    : ACCESSORIES;

            const accessory = catalog.find(
                (item) => item.id === accessoryId
            );

            if (!accessory) return state;

            if (
                state.selectedAccessories.includes(
                    accessoryId
                )
            ) {
                return {
                    selectedAccessories:
                        state.selectedAccessories.filter(
                            (id) => id !== accessoryId
                        ),
                };
            }

            let selectedAccessories = [
                ...state.selectedAccessories,
            ];

            // Exclusive accessory selection
            if (accessory.exclusiveGroup) {
                selectedAccessories =
                    selectedAccessories.filter((id) => {
                        const item = catalog.find(
                            (part) => part.id === id
                        );

                        return (
                            item?.exclusiveGroup !==
                            accessory.exclusiveGroup
                        );
                    });
            }

            if (
                typeof maxAccessories === "number" &&
                maxAccessories > 0 &&
                selectedAccessories.length >= maxAccessories
            ) {
                return state;
            }

            return {
                selectedAccessories: [
                    ...selectedAccessories,
                    accessoryId,
                ],
            };
        }),

    // Reset accessories
    resetConfiguration: () =>
        set({
            selectedAccessories: [],
        }),

    // Clear complete configuration
    clearConfiguration: () =>
        set({
            productId: null,
            selectedAccessories: [],
            isConfiguratorOpen: false,
            isSummaryOpen: false,
            arNotice: "",
        }),
}));