"use client";

import { useEffect, useState } from "react";
import { DefaultLoadingManager } from "three";

const INITIAL_STATE = {
    active: false,
    progress: 0,
    item: "",
    loaded: 0,
    total: 0,
    errors: [],
};

const subscribers = new Set();
let currentState = { ...INITIAL_STATE };
let notifyTimerId = null;
let installed = false;
let previousHandlers = null;

function flushNotifications() {
    notifyTimerId = null;
    const snapshot = currentState;
    subscribers.forEach((listener) => {
        listener(snapshot);
    });
}

function scheduleNotification() {
    if (notifyTimerId !== null) {
        return;
    }
    notifyTimerId = setTimeout(flushNotifications, 0);
}

function installManagerHooks() {
    if (installed) {
        return;
    }
    installed = true;

    previousHandlers = {
        onStart: DefaultLoadingManager.onStart,
        onLoad: DefaultLoadingManager.onLoad,
        onProgress: DefaultLoadingManager.onProgress,
        onError: DefaultLoadingManager.onError,
    };

    DefaultLoadingManager.onStart = (item, loaded, total) => {
        previousHandlers?.onStart?.(item, loaded, total);
        currentState = {
            ...currentState,
            active: true,
            item: item || "",
            loaded,
            total,
            progress: total > 0 ? Math.min(100, (loaded / total) * 100) : 0,
        };
        scheduleNotification();
    };

    DefaultLoadingManager.onProgress = (item, loaded, total) => {
        previousHandlers?.onProgress?.(item, loaded, total);
        currentState = {
            ...currentState,
            active: true,
            item: item || "",
            loaded,
            total,
            progress: total > 0 ? Math.min(100, (loaded / total) * 100) : 100,
        };
        scheduleNotification();
    };

    DefaultLoadingManager.onLoad = () => {
        previousHandlers?.onLoad?.();
        currentState = {
            ...currentState,
            active: false,
            progress: 100,
        };
        scheduleNotification();
    };

    DefaultLoadingManager.onError = (url) => {
        previousHandlers?.onError?.(url);
        currentState = {
            ...currentState,
            errors: url
                ? [...currentState.errors.slice(-9), url]
                : currentState.errors,
        };
        scheduleNotification();
    };
}

function uninstallManagerHooks() {
    if (!installed || subscribers.size > 0) {
        return;
    }
    installed = false;

    if (notifyTimerId !== null) {
        clearTimeout(notifyTimerId);
        notifyTimerId = null;
    }

    if (previousHandlers) {
        DefaultLoadingManager.onStart = previousHandlers.onStart;
        DefaultLoadingManager.onLoad = previousHandlers.onLoad;
        DefaultLoadingManager.onProgress = previousHandlers.onProgress;
        DefaultLoadingManager.onError = previousHandlers.onError;
        previousHandlers = null;
    }
}

export function useThreeLoadingProgress({ enabled = true } = {}) {
    const [state, setState] = useState(() =>
        enabled ? currentState : INITIAL_STATE
    );

    useEffect(() => {
        if (!enabled) {
            return undefined;
        }

        installManagerHooks();
        subscribers.add(setState);

        const syncId = setTimeout(() => {
            setState(currentState);
        }, 0);

        return () => {
            clearTimeout(syncId);
            subscribers.delete(setState);
            uninstallManagerHooks();
        };
    }, [enabled]);

    return state;
}
