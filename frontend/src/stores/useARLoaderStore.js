import { create } from "zustand";

export const useARLoaderStore = create((set) => ({
    active: false,
    status: "idle",
    targetConfigurationId: null,

    startPreparing: () =>
        set({
            active: true,
            status: "preparing",
            targetConfigurationId: null,
        }),

    startPreviewLoading: (configurationId) =>
        set({
            active: true,
            status: "loading-preview",
            targetConfigurationId: configurationId || null,
        }),

    dismiss: () =>
        set({
            active: false,
            status: "idle",
            targetConfigurationId: null,
        }),
}));
