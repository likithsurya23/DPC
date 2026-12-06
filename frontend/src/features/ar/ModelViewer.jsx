"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Smartphone } from "lucide-react";

import Button from "@/components/ui/Button";
import { SHOWROOM_CONFIG } from "@/config/showroomConfig";
import { useARSupport } from "@/hooks/useARSupport";
import {
    releaseExportedBlobURL,
    retainExportedBlobURL,
} from "@/services/glbExportService";
import {
    exportConfiguredGLBToUSDZ,
    launchIOSQuickLookAnchor,
} from "../../hooks/usdzFallback";
import WebXRPlacement from "./WebXRPlacement";

function isBlobURL(url) {
    return typeof url === "string" && url.startsWith("blob:");
}

export default function ModelViewer({
    modelURL,
    sceneViewerURL = "",
    iosURL,
    productName = "SHARP Printer",
    standalone = false,
    onModelLoaded,
    onModelError,
    onARSessionStarted,
    onARSessionEnded,
    hideLoadingIndicator = false,
    hideARButton = false,
    backgroundColor = SHOWROOM_CONFIG.environment.backgroundColor,
    arModes = "webxr scene-viewer quick-look",
}) {
    const viewerRef = useRef(null);
    const webxrRef = useRef(null);
    const device = useARSupport();
    const onModelLoadedRef = useRef(onModelLoaded);
    const onModelErrorRef = useRef(onModelError);
    const onARSessionStartedRef = useRef(onARSessionStarted);
    const onARSessionEndedRef = useRef(onARSessionEnded);
    const arSessionActiveRef = useRef(false);
    const cleanupReturnWatchRef = useRef(null);

    useEffect(() => {
        onModelLoadedRef.current = onModelLoaded;
    }, [onModelLoaded]);

    useEffect(() => {
        onModelErrorRef.current = onModelError;
    }, [onModelError]);

    useEffect(() => {
        onARSessionStartedRef.current = onARSessionStarted;
    }, [onARSessionStarted]);

    useEffect(() => {
        onARSessionEndedRef.current = onARSessionEnded;
    }, [onARSessionEnded]);

    const [isRegistered, setIsRegistered] = useState(false);
    const [isLoaded, setIsLoaded] = useState(false);
    const [canActivateAR, setCanActivateAR] = useState(false);
    const [arSupportChecked, setARSupportChecked] = useState(false);
    const [webxrSupported, setWebxrSupported] = useState(false);
    const [webxrFailed, setWebxrFailed] = useState(false);
    const [webxrPhase, setWebxrPhase] = useState("idle");
    const [isLaunchingAR, setIsLaunchingAR] = useState(false);
    const [usdzState, setUsdzState] = useState({
        sourceURL: "",
        status: "idle",
        usdzURL: "",
    });
    const [isQuickLookActive, setIsQuickLookActive] = useState(false);
    const usdzStateRef = useRef(usdzState);
    const usdzAttemptRef = useRef(0);
    const activeUsdzAttemptIdRef = useRef(0);
    const [error, setError] = useState("");
    const [arStatus, setARStatus] = useState("");

    useEffect(() => {
        usdzStateRef.current = usdzState;
    }, [usdzState]);

    const activeFallbackUsdzURL =
        !iosURL &&
        usdzState.sourceURL === modelURL &&
        usdzState.status === "ready"
            ? usdzState.usdzURL
            : "";

    const isPreparingUsdz = Boolean(
        device.isReady &&
            device.isIOS &&
            isLoaded &&
            modelURL &&
            !iosURL &&
            usdzState.sourceURL === modelURL &&
            usdzState.status === "preparing"
    );

    const hasUsdzError = Boolean(
        device.isIOS &&
            !iosURL &&
            usdzState.sourceURL === modelURL &&
            usdzState.status === "error"
    );

    const resolvedSceneViewerURL =
        sceneViewerURL && !isBlobURL(sceneViewerURL)
            ? sceneViewerURL
            : !isBlobURL(modelURL)
              ? modelURL
              : "";

    const rawModes = arModes.split(/\s+/).filter(Boolean);
    const requestedWebXR = device.isIOS ? false : rawModes.includes("webxr");

    const activeSrcURL =
        device.isAndroid &&
        (!requestedWebXR || !webxrSupported || webxrFailed) &&
        resolvedSceneViewerURL
            ? resolvedSceneViewerURL
            : modelURL;

    const isActiveSrcBlob = isBlobURL(activeSrcURL);

    // Retain active Blob URL across cache trims while ModelViewer references it.
    useEffect(() => {
        if (!isBlobURL(modelURL)) return;
        retainExportedBlobURL(modelURL);
        return () => {
            releaseExportedBlobURL(modelURL);
        };
    }, [modelURL]);

    // Build platform-appropriate ar-modes so Android WebXR is prioritized,
    // Scene Viewer never receives a browser-local Blob URL, and WebXR failures
    // switch to Scene Viewer rather than retrying WebXR.
    const computedArModes = (() => {
        if (device.isIOS) {
            return "quick-look";
        }
        const filtered = rawModes.filter(
            (mode) =>
                !(device.isAndroid && mode === "quick-look") &&
                !(isActiveSrcBlob && mode === "scene-viewer") &&
                !(webxrFailed && mode === "webxr")
        );
        return (
            filtered.join(" ") ||
            (device.isAndroid && isActiveSrcBlob ? "webxr" : "webxr quick-look")
        );
    })();
    const computedModesList = computedArModes.split(/\s+/).filter(Boolean);
    const webxrModeEnabled = computedModesList.includes("webxr");

    // Revoke generated USDZ object URL when superseded or unmounted.
    useEffect(() => {
        const currentUrl = usdzState.usdzURL;
        return () => {
            if (currentUrl) {
                URL.revokeObjectURL(currentUrl);
            }
        };
    }, [usdzState.usdzURL]);

    // Clean up Quick Look return listener on unmount.
    useEffect(() => {
        return () => {
            cleanupReturnWatchRef.current?.();
            cleanupReturnWatchRef.current = null;
        };
    }, []);

    const prepareFallbackUsdz = useCallback(async (targetModelURL) => {
        if (!targetModelURL) return "";

        const attemptId = ++usdzAttemptRef.current;
        activeUsdzAttemptIdRef.current = attemptId;
        setUsdzState({
            sourceURL: targetModelURL,
            status: "preparing",
            usdzURL: "",
        });

        try {
            const generatedUrl = await exportConfiguredGLBToUSDZ(targetModelURL);
            if (usdzAttemptRef.current !== attemptId) {
                URL.revokeObjectURL(generatedUrl);
                return "";
            }
            setUsdzState({
                sourceURL: targetModelURL,
                status: "ready",
                usdzURL: generatedUrl,
            });
            return generatedUrl;
        } catch (usdzError) {
            if (usdzAttemptRef.current === attemptId) {
                console.warn("[AR] iOS USDZ preparation failed:", {
                    message: usdzError?.message ?? String(usdzError),
                });
                setUsdzState({
                    sourceURL: targetModelURL,
                    status: "error",
                    usdzURL: "",
                });
            }
            return "";
        } finally {
            if (activeUsdzAttemptIdRef.current === attemptId) {
                activeUsdzAttemptIdRef.current = 0;
            }
        }
    }, []);

    // Pre-prepare iOS USDZ fallback whenever the active model source changes without an explicit iosURL.
    useEffect(() => {
        if (!device.isReady || !device.isIOS || !isLoaded || !modelURL || iosURL) {
            return;
        }

        const current = usdzStateRef.current;
        const isLivePreparing =
            current.status === "preparing" &&
            activeUsdzAttemptIdRef.current !== 0 &&
            activeUsdzAttemptIdRef.current === usdzAttemptRef.current;

        if (
            current.sourceURL === modelURL &&
            (current.status === "ready" || isLivePreparing)
        ) {
            return;
        }

        const attemptRefSnapshot = usdzAttemptRef;
        let cancelled = false;

        Promise.resolve().then(() => {
            if (!cancelled) {
                void prepareFallbackUsdz(modelURL);
            }
        });

        return () => {
            cancelled = true;
            attemptRefSnapshot.current += 1;
        };
    }, [device.isReady, device.isIOS, isLoaded, modelURL, iosURL, prepareFallbackUsdz]);

    // Pause background <model-viewer> rendering while WebXR AR camera is active.
    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer) return;

        if (webxrPhase !== "idle") {
            viewer.pause?.();
        } else {
            viewer.play?.();
        }
    }, [webxrPhase]);

    // Register the custom element on the browser only.
    useEffect(() => {
        let active = true;

        import("@google/model-viewer")
            .then(() => customElements.whenDefined("model-viewer"))
            .then(() => {
                if (active) {
                    setIsRegistered(true);
                }
            })
            .catch((initError) => {
                console.error("[AR] Failed to register model-viewer:", {
                    message: initError?.message ?? String(initError),
                });
                if (active) {
                    const message = "Unable to initialize the AR viewer.";
                    setError(message);
                    onModelErrorRef.current?.(message);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (!isRegistered) return;

        const viewer = viewerRef.current;

        if (!viewer) return;

        let active = true;
        const probeTimers = [];

        // Ensure React 19 custom-element property reflection sets boolean `ar = true`
        // rather than empty string `""` (falsy), which would disable all AR modes.
        viewer.ar = true;
        viewer.setAttribute("ar", "");

        async function evaluateARCapabilities(reason) {
            if (!active || !viewer) return;

            try {
                if (viewer.updateComplete) {
                    await viewer.updateComplete;
                }
            } catch {
                // Ignore update settlement rejections during teardown
            }

            if (!active || !viewer) return;

            const supported = Boolean(viewer.canActivateAR);
            setCanActivateAR(supported);

            if (supported || reason === "settled") {
                setARSupportChecked(true);
                console.info("[AR] Capability detection:", {
                    reason,
                    canActivateAR: supported,
                    webxrSupported,
                    loaded: Boolean(viewer.loaded),
                    isAndroid: device.isAndroid,
                    isIOS: device.isIOS,
                    isSecureContext: device.isSecureContext,
                });
            }
        }

        function handleLoad() {
            if (!active) return;

            setIsLoaded(true);
            setError("");
            onModelLoadedRef.current?.();

            void webxrRef.current?.preload?.();
            void evaluateARCapabilities("load");

            // Model Viewer checks Scene Viewer / Quick Look asynchronously.
            probeTimers.push(
                window.setTimeout(() => void evaluateARCapabilities("recheck-250ms"), 250),
                window.setTimeout(() => void evaluateARCapabilities("recheck-750ms"), 750),
                window.setTimeout(() => void evaluateARCapabilities("settled"), 1500)
            );
        }

        function handleError(event) {
            const detail = event?.detail;
            console.error("[AR] Model Viewer failed to load configured model:", {
                modelURL: activeSrcURL,
                type: detail?.type ?? "unknown",
                sourceError: detail?.sourceError?.message ?? detail?.sourceError ?? null,
            });
            const message = "Unable to load the configured 3D printer model.";
            setError(message);
            onModelErrorRef.current?.(message);
        }

        function handleARStatus(event) {
            const status = event?.detail?.status || "";
            setARStatus(status);

            console.info("[AR] Status changed:", {
                status,
                canActivateAR: Boolean(viewer.canActivateAR),
            });

            if (status === "failed") {
                arSessionActiveRef.current = false;
                void evaluateARCapabilities("ar-status-failed");
                setIsLaunchingAR(false);
                console.error("[AR] Model Viewer reported AR activation failure:", {
                    modelURL: activeSrcURL,
                    iosURL: iosURL || activeFallbackUsdzURL || null,
                    isAndroid: device.isAndroid,
                    isIOS: device.isIOS,
                    isSecureContext: device.isSecureContext,
                });
                setError("Unable to start AR. Tap Launch AR Experience to retry.");
            } else if (status === "session-started") {
                setError("");
                setIsLaunchingAR(false);
                if (!arSessionActiveRef.current) {
                    arSessionActiveRef.current = true;
                    onARSessionStartedRef.current?.();
                }
            } else if (status === "not-presenting") {
                setIsLaunchingAR(false);
                if (arSessionActiveRef.current) {
                    arSessionActiveRef.current = false;
                    cleanupReturnWatchRef.current?.();
                    cleanupReturnWatchRef.current = null;
                    setIsQuickLookActive(false);
                    onARSessionEndedRef.current?.();
                }
            }
        }

        viewer.addEventListener("load", handleLoad);
        viewer.addEventListener("error", handleError);
        viewer.addEventListener("ar-status", handleARStatus);

        if (viewer.loaded) {
            handleLoad();
        } else {
            void evaluateARCapabilities("mount");
        }

        return () => {
            active = false;
            probeTimers.forEach((timerId) => window.clearTimeout(timerId));

            viewer.removeEventListener("load", handleLoad);
            viewer.removeEventListener("error", handleError);
            viewer.removeEventListener("ar-status", handleARStatus);
        };
    }, [
        isRegistered,
        activeSrcURL,
        activeFallbackUsdzURL,
        computedArModes,
        iosURL,
        device.isAndroid,
        device.isIOS,
        device.isSecureContext,
        webxrSupported,
    ]);

    const watchQuickLookReturn = useCallback(() => {
        cleanupReturnWatchRef.current?.();

        let sawHidden = false;
        let completed = false;

        const handleVisibilityChange = () => {
            if (completed) return;
            if (document.visibilityState === "hidden") {
                sawHidden = true;
                return;
            }
            if (sawHidden && document.visibilityState === "visible") {
                completed = true;
                cleanupReturnWatchRef.current?.();
                cleanupReturnWatchRef.current = null;
                setIsQuickLookActive(false);
                arSessionActiveRef.current = false;
                onARSessionEndedRef.current?.();
            }
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);

        cleanupReturnWatchRef.current = () => {
            completed = true;
            document.removeEventListener("visibilitychange", handleVisibilityChange);
        };
    }, []);

    const handleLaunchAR = useCallback(async () => {
        const viewer = viewerRef.current;

        if (!viewer || isLaunchingAR || isPreparingUsdz || webxrPhase !== "idle") {
            return;
        }

        setError("");

        // 1. Prioritize coordinated WebXR floor placement on supported Android devices
        //    when WebXR mode is enabled.
        if (
            device.isAndroid &&
            webxrModeEnabled &&
            webxrSupported &&
            !webxrFailed &&
            webxrRef.current
        ) {
            setIsLaunchingAR(true);
            try {
                const started = await webxrRef.current.start();
                if (!started && resolvedSceneViewerURL) {
                    setError(
                        "In-browser AR couldn’t start. Tap Launch AR Experience again to use Scene Viewer."
                    );
                }
            } finally {
                setIsLaunchingAR(false);
            }
            return;
        }

        // 2. Prioritize Apple Quick Look on iOS: explicit iosURL takes precedence,
        //    otherwise use pre-prepared USDZ fallback or retry preparation on tap.
        if (device.isIOS) {
            if (iosURL) {
                setIsLaunchingAR(true);
                try {
                    viewer.ar = true;
                    await viewer.activateAR();
                    if (!arSessionActiveRef.current) {
                        arSessionActiveRef.current = true;
                        setIsQuickLookActive(true);
                        onARSessionStartedRef.current?.();
                        watchQuickLookReturn();
                    }
                } catch (activationError) {
                    console.error("[AR] Quick Look activation failed:", {
                        message: activationError?.message ?? String(activationError),
                    });
                    setError("Unable to launch Quick Look. Tap Launch AR Experience to retry.");
                } finally {
                    setIsLaunchingAR(false);
                }
                return;
            }

            if (activeFallbackUsdzURL) {
                setIsLaunchingAR(true);
                try {
                    if (launchIOSQuickLookAnchor(activeFallbackUsdzURL)) {
                        arSessionActiveRef.current = true;
                        setIsQuickLookActive(true);
                        onARSessionStartedRef.current?.();
                        watchQuickLookReturn();
                    } else {
                        setError("Unable to open Quick Look. Tap Launch AR Experience to retry.");
                    }
                } finally {
                    setIsLaunchingAR(false);
                }
                return;
            }

            setIsLaunchingAR(true);
            try {
                const retryUrl = await prepareFallbackUsdz(modelURL);
                if (!retryUrl) {
                    setError(
                        "Unable to prepare Quick Look 3D asset. Tap Launch AR Experience to retry."
                    );
                } else if (launchIOSQuickLookAnchor(retryUrl)) {
                    arSessionActiveRef.current = true;
                    setIsQuickLookActive(true);
                    onARSessionStartedRef.current?.();
                    watchQuickLookReturn();
                } else {
                    setError("Quick Look asset is ready. Tap Launch AR Experience to open.");
                }
            } finally {
                setIsLaunchingAR(false);
            }
            return;
        }

        // 3. Android Scene Viewer fallback — guard strictly against browser-local Blob URLs.
        if (device.isAndroid && isBlobURL(viewer.src)) {
            setError(
                "WebXR AR is required for browser-assembled models on this device."
            );
            return;
        }

        setIsLaunchingAR(true);
        try {
            viewer.ar = true;
            await viewer.activateAR();
        } catch (activationError) {
            console.error("[AR] Automatic AR activation failed:", {
                message: activationError?.message ?? String(activationError),
                isIOS: device.isIOS,
                isAndroid: device.isAndroid,
                canActivateAR: Boolean(viewer.canActivateAR),
                modelURL: activeSrcURL,
            });
            setError(
                "Unable to launch AR on this browser. Tap Launch AR Experience to retry."
            );
        } finally {
            setIsLaunchingAR(false);
        }
    }, [
        activeFallbackUsdzURL,
        activeSrcURL,
        device.isAndroid,
        device.isIOS,
        iosURL,
        isLaunchingAR,
        isPreparingUsdz,
        modelURL,
        prepareFallbackUsdz,
        resolvedSceneViewerURL,
        watchQuickLookReturn,
        webxrFailed,
        webxrModeEnabled,
        webxrPhase,
        webxrSupported,
    ]);

    if (!modelURL) {
        return <p>No AR model available.</p>;
    }

    if (!isRegistered) {
        return (
            <div className="flex h-full items-center justify-center">
                <p className="text-sm text-gray-500">
                    {error || "Initializing AR viewer..."}
                </p>
            </div>
        );
    }

    const effectiveIosURL = iosURL || activeFallbackUsdzURL || undefined;
    const isAndroidSceneViewerReady =
        device.isAndroid && Boolean(resolvedSceneViewerURL) && canActivateAR;
    const isARSupported =
        (device.isAndroid &&
            ((webxrModeEnabled && webxrSupported && !webxrFailed) ||
                isAndroidSceneViewerReady)) ||
        (device.isIOS &&
            (canActivateAR ||
                Boolean(effectiveIosURL) ||
                isPreparingUsdz ||
                hasUsdzError)) ||
        (!device.isAndroid && !device.isIOS && canActivateAR);

    const launchBusy =
        isLaunchingAR || isPreparingUsdz || webxrPhase === "starting";

    return (
        <div className="relative h-full w-full">
            <WebXRPlacement
                ref={webxrRef}
                headless
                modelURL={modelURL}
                standalone={standalone}
                onSupportDetected={setWebxrSupported}
                onPhaseChange={setWebxrPhase}
                onSessionStarted={onARSessionStarted}
                onSessionEnded={onARSessionEnded}
                onError={(msg) => {
                    setWebxrFailed(true);
                    setError(
                        resolvedSceneViewerURL
                            ? `${msg} Tap Launch AR Experience to try Scene Viewer.`
                            : msg
                    );
                }}
            />

            <model-viewer
                ref={viewerRef}
                src={activeSrcURL}
                ios-src={effectiveIosURL}
                alt={`3D model of ${productName}`}
                ar={true}
                ar-modes={computedArModes}
                ar-placement="floor"
                ar-scale="fixed"
                camera-controls={webxrPhase === "idle"}
                disable-zoom={true}
                shadow-intensity={device.isMobile ? "0.4" : "1"}
                touch-action="pan-y"
                loading="eager"
                aria-hidden={webxrPhase !== "idle"}
                style={{
                    width: "100%",
                    height: "100%",
                    backgroundColor,
                    visibility: webxrPhase !== "idle" ? "hidden" : "visible",
                }}
            >
                {/* Suppress default floating icon so our unified action button handles direct launch */}
                <span slot="ar-button" aria-hidden="true" hidden />
            </model-viewer>

            {!isLoaded && !error && !hideLoadingIndicator && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-xs text-gray-600 shadow-xs">
                        <LoaderCircle size={14} className="animate-spin text-[#d71920]" />
                        <span>Loading printer model...</span>
                    </div>
                </div>
            )}

            {!hideARButton && isLoaded && isARSupported && (
                <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 -translate-x-1/2 md:bottom-5">
                    <Button
                        icon={launchBusy ? LoaderCircle : Smartphone}
                        iconSize={13}
                        iconClassName={launchBusy ? "animate-spin md:h-4 md:w-4" : "md:h-4 md:w-4"}
                        onClick={handleLaunchAR}
                        disabled={launchBusy}
                        className="min-h-[30px] whitespace-nowrap px-3.5 py-1.5 text-[11px] md:min-h-[44px] md:px-6 md:py-3 md:text-sm"
                    >
                        {isPreparingUsdz
                            ? "Preparing USDZ..."
                            : hasUsdzError
                              ? "Retry AR Preparation"
                              : launchBusy
                                ? "Preparing AR..."
                                : "Launch AR Experience"}
                    </Button>
                </div>
            )}

            {!hideARButton && isLoaded && arSupportChecked && !isARSupported && (
                <div className="absolute bottom-2.5 left-1/2 w-[92%] max-w-sm -translate-x-1/2 rounded-lg border border-gray-100 bg-white/95 px-2.5 py-1.5 text-center shadow-xs md:bottom-5 md:w-[90%] md:rounded-xl md:p-3 md:shadow-sm">
                    <p className="text-[10px] leading-snug text-gray-500 md:text-xs">
                        AR is unavailable on this device or browser.
                        You can still explore the 3D model.
                    </p>
                </div>
            )}

            {error && (
                <div
                    role="alert"
                    className="absolute left-4 right-4 top-4 z-20 rounded-xl border border-red-200 bg-red-50/95 p-3.5 text-center text-xs font-medium text-red-700 shadow-xs"
                >
                    {error}
                </div>
            )}

            {webxrPhase === "starting" && (
                <p role="status" className="sr-only">
                    Starting AR session...
                </p>
            )}

            {(arStatus === "session-started" ||
                isQuickLookActive ||
                webxrPhase === "scanning" ||
                webxrPhase === "ready" ||
                webxrPhase === "placed") && (
                <p role="status" className="sr-only">
                    AR session started.
                </p>
            )}
        </div>
    );
}
