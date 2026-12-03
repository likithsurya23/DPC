import { create } from "zustand";

export const useARLoaderStore = create((set) => ({
    active: false,
    status: "idle",
    targetConfigurationId: null,
    preparedConfig: null,

    startPreparing: () =>
        set({
            active: true,
            status: "preparing",
            targetConfigurationId: null,
            preparedConfig: null,
        }),

    startPreviewLoading: (configurationId, preparedConfig = null) =>
        set({
            active: true,
            status: "loading-preview",
            targetConfigurationId: configurationId || null,
            preparedConfig: preparedConfig || null,
        }),

    dismiss: () =>
        set({
            active: false,
            status: "idle",
            targetConfigurationId: null,
            preparedConfig: null,
        }),
}));
