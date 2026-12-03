"use client";

import Button from "@/components/ui/Button";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useGLTF } from "@react-three/drei";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
    ArrowLeft,
    ChevronUp,
    LoaderCircle,
    QrCode,
    RotateCcw,
    ScanLine,
    X,
} from "lucide-react";

import Navigation from "@/components/layout/Navigation";
import BrandLogo from "@/components/layout/BrandLogo";
import ModelViewer from "./ModelViewer";
import ARQRCode from "./ARQRCode";
import WebXRPlacement from "./WebXRPlacement";

import { APP_CONFIG } from "@/config/appConfig";
import { getARPageURL } from "@/config/apiConfig";
import { createARSession, getARConfiguration } from "@/services/arService";
import { useARSupport } from "@/hooks/useARSupport";
import { useARLoaderStore } from "@/stores/useARLoaderStore";
import { useShowroomStore } from "@/stores/useShowroomStore";
import { useConfigurationStore } from "@/stores/useConfigurationStore";

gsap.registerPlugin(useGSAP);

const DynamicARShowroomCanvas = dynamic(
    () => import("./ARShowroomCanvas"),
    { ssr: false }
);

const DynamicARShowroomBackground = dynamic(
    () => import("./ARShowroomCanvas").then((module) => module.ARShowroomBackground),
    { ssr: false }
);

function PhonePreview({
    configuration,
    onLoaded: onPreviewLoaded,
    onError: onPreviewError,
    hideInlineLoader = false,
    showSecureWarning = false,
}) {
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);

    const onLoaded = useCallback(() => {
        setReady(true);
        onPreviewLoaded?.();
    }, [onPreviewLoaded]);

    const onCanvasError = useCallback(() => {
        setFailed(true);
    }, []);

    return (
        <section
            aria-label="Configured printer preview"
            className="relative isolate mx-auto h-full w-full max-w-[360px] overflow-hidden rounded-[2rem] border-[6px] border-[#151619] bg-[#e4e6eb] shadow-[0_0_0_1.5px_#777982,0_0_0_3px_#27282b,0_18px_28px_-14px_#252c4399] md:aspect-[0.52] md:h-auto md:max-h-none md:max-w-[340px] md:rounded-[3rem] md:border-[8px] md:shadow-[0_0_0_2px_#777982,0_0_0_4px_#27282b,0_26px_30px_-18px_#252c43aa]"
        >
            <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-2 z-20 h-3.5 w-16 -translate-x-1/2 rounded-full bg-[#151619] md:top-3 md:h-5 md:w-26" />
            <div className="absolute inset-0">
                {failed ? (
                    <ModelViewer
                        modelURL={configuration.modelURL}
                        iosURL={configuration.iosURL}
                        productName={configuration.productName}
                        onModelLoaded={onLoaded}
                        onModelError={onPreviewError}
                        hideLoadingIndicator={hideInlineLoader}
                    />
                ) : (
                    <DynamicARShowroomCanvas
                        modelURL={configuration.modelURL}
                        onModelLoaded={onLoaded}
                        onModelError={onCanvasError}
                        phonePreview
                    />
                )}
            </div>
            {!ready && !failed && !hideInlineLoader && (
                <div role="status" className="pointer-events-none absolute inset-0 grid place-content-center gap-2 text-center text-sm text-slate-700">
                    <LoaderCircle className="mx-auto animate-spin text-red-600 motion-reduce:animate-none" size={24} />
                    Loading 3D preview…
                </div>
            )}
            {showSecureWarning && (
                <p className="pointer-events-none absolute inset-x-3 bottom-2 z-20 rounded-lg bg-amber-50/95 px-2.5 py-1 text-center text-[10px] leading-snug text-amber-800 shadow-xs md:hidden">
                    A secure HTTPS connection is required for browser-based WebXR AR.
                </p>
            )}
        </section>
    );
}

function getLocalDeviceConfiguration() {
    const currentConfigState = useConfigurationStore.getState();
    if (currentConfigState.productId) {
        return {
            productId: currentConfigState.productId,
            accessoryIds: currentConfigState.selectedAccessories || [],
        };
    }

    if (typeof window !== "undefined") {
        try {
            const raw = window.sessionStorage.getItem("dpc:active-ar-config");
            if (raw) {
                const parsed = JSON.parse(raw);
                if (typeof parsed?.productId === "string" && parsed.productId) {
                    return {
                        productId: parsed.productId,
                        accessoryIds: Array.isArray(parsed.accessoryIds)
                            ? parsed.accessoryIds
                            : [],
                    };
                }
            }
        } catch {
            // Ignore storage unavailability
        }
    }

    return null;
}

export default function ARViewer({ configurationId, configuredAppUrl = "", fontClassName = "" }) {
    const router = useRouter();
    const queryClient = useQueryClient();
    const containerRef = useRef(null);
    const qrSheetRef = useRef(null);
    const qrBackdropRef = useRef(null);
    const device = useARSupport();
    const [showMobileQR, setShowMobileQR] = useState(false);
    const [previewError, setPreviewError] = useState("");
    const [previewRetryKey, setPreviewRetryKey] = useState(0);
    const [qrExpired, setQrExpired] = useState(false);
    const openedPreviewRef = useRef(false);

    useEffect(() => {
        if (!showMobileQR) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, [showMobileQR]);

    useEffect(() => {
        const handleResize = () => {
            if (!device.isMobile && window.innerWidth >= 768) {
                setShowMobileQR(false);
            }
        };
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [device.isMobile]);

    const loaderActive = useARLoaderStore((state) => state.active);
    const loaderTargetId = useARLoaderStore((state) => state.targetConfigurationId);
    const dismissARLoader = useARLoaderStore((state) => state.dismiss);
    const isTransitionLoaderActive =
        loaderActive && (!loaderTargetId || loaderTargetId === configurationId);

    const normalizedToken =
        typeof configurationId === "string" ? configurationId.trim() : "";

    const [pendingPreparedConfig] = useState(() => {
        const prepared = useARLoaderStore.getState().preparedConfig;
        return prepared?.configurationId &&
            prepared.configurationId === normalizedToken
            ? prepared
            : null;
    });
    const [issuedSession, setIssuedSession] = useState(null);
    const [sessionError, setSessionError] = useState(null);
    const [sessionAttempt, setSessionAttempt] = useState(0);

    useEffect(() => {
        if (!pendingPreparedConfig) return;

        let cancelled = false;
        const controller = new AbortController();

        createARSession(pendingPreparedConfig.configurationId, {
            productId: pendingPreparedConfig.productId,
            accessoryIds: pendingPreparedConfig.accessoryIds || [],
            signal: controller.signal,
        })
            .then((session) => {
                if (cancelled) return;
                setIssuedSession(session);
                setSessionError(null);

                if (typeof window !== "undefined" && session?.token) {
                    window.history.replaceState(
                        null,
                        "",
                        `${APP_CONFIG.routes.ar}/${encodeURIComponent(session.token)}`
                    );
                }

                dismissARLoader();
            })
            .catch((err) => {
                if (cancelled || err?.name === "AbortError" || controller.signal.aborted) {
                    return;
                }
                setSessionError(err);
                dismissARLoader();
            });

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [dismissARLoader, pendingPreparedConfig, sessionAttempt]);

    const {
        data: queriedConfiguration,
        isPending: isQueryPending,
        isError: isQueryError,
        error: queryError,
        refetch,
    } = useQuery({
        queryKey: ["ar-configuration", normalizedToken],
        queryFn: ({ signal }) => getARConfiguration(normalizedToken, { signal }),
        enabled: Boolean(normalizedToken) && !pendingPreparedConfig,
        staleTime: 0,
        gcTime: 0,
        refetchOnMount: "always",
        refetchOnWindowFocus: false,
        retry: false,
    });

    const configuration = issuedSession || queriedConfiguration;
    const isPending = pendingPreparedConfig
        ? !issuedSession && !sessionError
        : isQueryPending;
    const isError = Boolean(sessionError) || isQueryError;
    const error = sessionError || queryError;
    const activeToken = issuedSession?.token || normalizedToken;

    useEffect(() => {
        if (configuration?.modelURL) {
            openedPreviewRef.current = true;
        }
    }, [configuration?.modelURL]);

    const restoreToSummary = useCallback(
        ({ notice = "", targetConfig = null, replace = false } = {}) => {
            const localConfig = targetConfig || getLocalDeviceConfiguration();
            const targetProductId =
                localConfig?.productId || APP_CONFIG.defaultProductId;
            const targetAccessories = Array.isArray(localConfig?.accessoryIds)
                ? localConfig.accessoryIds
                : [];

            useShowroomStore.setState({
                mode: "product",
                selectedProduct: targetProductId,
                isTransitioning: false,
                autoRotate: false,
                cameraCommand: null,
            });

            useConfigurationStore.setState({
                productId: targetProductId,
                selectedAccessories: targetAccessories,
                isConfiguratorOpen: false,
                isSummaryOpen: true,
                arNotice: notice,
            });

            if (replace) {
                router.replace(APP_CONFIG.routes.showroom);
            } else {
                router.push(APP_CONFIG.routes.showroom);
            }
        },
        [router]
    );

    const isExpiredError =
        isError && (error?.status === 410 || error?.code === "QR_EXPIRED");
    const isInvalidLinkError =
        !normalizedToken ||
        (isError && (error?.status === 404 || error?.code === "INVALID_AR_LINK"));

    // On expiry response, return to configuration ONLY if this device already has local access.
    useEffect(() => {
        if (!isExpiredError || openedPreviewRef.current) return;

        const localConfig = getLocalDeviceConfiguration();
        if (localConfig) {
            restoreToSummary({
                notice: "This QR code has expired",
                targetConfig: localConfig,
                replace: true,
            });
        }
    }, [isExpiredError, restoreToSummary]);

    useEffect(() => {
        if ((isError || !normalizedToken) && isTransitionLoaderActive) {
            dismissARLoader();
        }
    }, [dismissARLoader, isError, isTransitionLoaderActive, normalizedToken]);

    const handleQRExpire = useCallback(() => {
        setQrExpired(true);
        queryClient.removeQueries({
            queryKey: ["ar-configuration", activeToken],
        });

        restoreToSummary({
            notice: "This QR code has expired",
            targetConfig: configuration?.productId
                ? {
                    productId: configuration.productId,
                    accessoryIds: configuration.accessoryIds || [],
                }
                : null,
            replace: true,
        });
    }, [activeToken, configuration, queryClient, restoreToSummary]);

    const handlePreviewLoaded = useCallback(() => {
        setPreviewError("");
        dismissARLoader();
    }, [dismissARLoader]);

    const handlePreviewError = useCallback(
        (message) => {
            dismissARLoader();
            setPreviewError(
                message || "Unable to load the configured 3D printer preview."
            );
        },
        [dismissARLoader]
    );

    const modelURL = configuration?.modelURL;

    const handleRetrySession = useCallback(() => {
        if (pendingPreparedConfig) {
            setSessionError(null);
            setSessionAttempt((value) => value + 1);
            return;
        }
        refetch();
    }, [pendingPreparedConfig, refetch]);

    const handleRetryPreview = useCallback(() => {
        setPreviewError("");
        if (modelURL) {
            useGLTF.clear(modelURL);
        }
        useARLoaderStore.getState().startPreviewLoading(activeToken);
        setPreviewRetryKey((value) => value + 1);
    }, [activeToken, modelURL]);

    const pageURL = getARPageURL(activeToken, configuredAppUrl);

    const handleBackToReview = useCallback(() => {
        restoreToSummary({
            notice: qrExpired || isExpiredError ? "This QR code has expired" : "",
            targetConfig: configuration?.productId
                ? {
                    productId: configuration.productId,
                    accessoryIds: configuration.accessoryIds || [],
                }
                : null,
        });
    }, [configuration, isExpiredError, qrExpired, restoreToSummary]);

    useGSAP(
        () => {
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
            const items = containerRef.current?.querySelectorAll("[data-ar-anim]");
            if (!items?.length) return;

            gsap.from(items, {
                opacity: 0,
                y: 12,
                duration: 0.45,
                stagger: 0.06,
                ease: "power2.out",
                clearProps: "opacity,transform",
            });
        },
        {
            scope: containerRef,
            dependencies: [isPending, isError, device.isReady, device.isMobile],
            revertOnUpdate: true,
        }
    );

    useGSAP(
        () => {
            const sheet = qrSheetRef.current;
            const backdrop = qrBackdropRef.current;
            if (!sheet || !backdrop) return;

            const reducedMotion = window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches;

            if (reducedMotion) {
                gsap.set(sheet, {
                    yPercent: showMobileQR ? 0 : 100,
                    autoAlpha: showMobileQR ? 1 : 0,
                });
                gsap.set(backdrop, { autoAlpha: showMobileQR ? 1 : 0 });
                return;
            }

            if (showMobileQR) {
                gsap.to(backdrop, {
                    autoAlpha: 1,
                    duration: 0.25,
                    ease: "power2.out",
                    overwrite: "auto",
                });
                gsap.fromTo(
                    sheet,
                    { yPercent: 100, autoAlpha: 1 },
                    {
                        yPercent: 0,
                        autoAlpha: 1,
                        duration: 0.36,
                        ease: "power3.out",
                        overwrite: "auto",
                    }
                );
            } else {
                gsap.to(backdrop, {
                    autoAlpha: 0,
                    duration: 0.24,
                    ease: "power2.in",
                    overwrite: "auto",
                });
                gsap.to(sheet, {
                    yPercent: 100,
                    autoAlpha: 0,
                    duration: 0.3,
                    ease: "power3.in",
                    overwrite: "auto",
                });
            }
        },
        { scope: containerRef, dependencies: [showMobileQR] }
    );

    return (
        <main
            ref={containerRef}
            className={`relative flex w-full flex-col bg-[#f3f4f6] ${device.isMobile
                    ? "h-dvh overflow-hidden"
                    : "h-dvh overflow-hidden md:h-auto md:min-h-dvh md:overflow-x-clip md:overflow-y-visible"
                } ${fontClassName}`}
        >
            {device.isReady && !device.isMobile && (
                <div
                    aria-hidden="true"
                    className="pointer-events-none fixed inset-0 bg-linear-to-b from-[#dedfe2] via-[#e4e4e6] to-[#efeff1]"
                >
                    <DynamicARShowroomBackground />
                </div>
            )}

            {/* Common Showroom Header */}
            <header
                data-ar-anim="header"
                className="
                    relative z-30 shrink-0
                    flex items-center justify-between gap-2
                    px-3 py-2 sm:gap-4 sm:px-5 sm:py-5 md:px-12 md:py-6
                "
            >
                <Link
                    href={APP_CONFIG.routes.home}
                    className="
                        pointer-events-auto min-w-0 truncate rounded-sm select-none
                        text-xs font-bold tracking-[-0.03em] text-[#24282e]
                        focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d71920]
                        min-[360px]:text-sm sm:text-lg md:text-[1.35rem]
                    "
                >
                    <BrandLogo />
                </Link>

                <div className="pointer-events-auto shrink-0">
                    <Navigation />
                </div>
            </header>

            {!isInvalidLinkError && !isExpiredError && (
                <div className="relative z-30 px-3 pt-1 sm:px-5 md:px-12">
                    <Button
                        data-ar-anim="back"
                        icon={ArrowLeft}
                        size="compact"
                        onClick={handleBackToReview}
                    >
                        Back
                    </Button>
                </div>
            )}

            {isInvalidLinkError ? (
                <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
                    <h2 className="text-xl font-bold text-[#152336]">
                        Invalid AR link
                    </h2>
                    <p className="max-w-sm text-sm text-gray-500">
                        This AR link is missing, altered, or no longer recognized.
                    </p>
                </div>
            ) : isExpiredError ? (
                <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
                    <h2 className="text-xl font-bold text-[#152336]">
                        This QR code has expired
                    </h2>
                    <p className="max-w-sm text-sm text-gray-500">
                        This QR code session was valid for 3 minutes and has expired.
                    </p>
                </div>
            ) : isPending ? (
                isTransitionLoaderActive ? null : (
                    <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 px-4 py-12">
                        <LoaderCircle size={36} className="animate-spin text-[#d71920]" />
                        <p className="text-sm font-medium text-gray-600">
                            Preparing AR experience...
                        </p>
                    </div>
                )
            ) : isError ? (
                <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
                    <h2 className="text-xl font-bold text-[#152336]">
                        Unable to load configuration
                    </h2>
                    <p className="max-w-sm text-sm text-gray-500">
                        Check your backend connection or verify that the AR configuration exists.
                    </p>
                    {error?.message ? (
                        <p className="max-w-md rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                            {error.message}
                        </p>
                    ) : null}
                    <Button onClick={() => refetch()}>
                        Try Again
                    </Button>
                </div>
            ) : device.isReady && device.isMobile ? (
                <section className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-3 pt-1 sm:px-5">
                    <div className="shrink-0 text-center">
                        <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#d71920]">
                            Augmented Reality
                        </p>
                        <h1 className="mt-0.5 text-lg font-extrabold leading-tight text-[#111827]">
                            {configuration.productName}
                        </h1>
                    </div>

                    <div className="relative mt-1.5 min-h-[160px] flex-1 overflow-hidden rounded-[20px] border border-gray-100 bg-white shadow-md">
                        <div className="absolute inset-0">
                            <ModelViewer
                                key={`${configuration.modelURL}-${previewRetryKey}`}
                                modelURL={configuration.modelURL}
                                iosURL={configuration.iosURL}
                                productName={configuration.productName}
                                onModelLoaded={handlePreviewLoaded}
                                onModelError={handlePreviewError}
                                hideLoadingIndicator={isTransitionLoaderActive}
                            />
                        </div>
                        {previewError && (
                            <div className="absolute inset-x-4 bottom-3 z-30 flex justify-center">
                                <Button
                                    icon={RotateCcw}
                                    size="compact"
                                    onClick={handleRetryPreview}
                                >
                                    Retry
                                </Button>
                            </div>
                        )}
                        {!device.isSecureContext && (
                            <p className="pointer-events-none absolute inset-x-3 bottom-2 z-20 rounded-lg bg-amber-50/95 px-2.5 py-1 text-center text-[10px] leading-snug text-amber-800 shadow-xs">
                                A secure HTTPS connection is required for browser-based WebXR AR.
                            </p>
                        )}
                    </div>

                    <div className="mt-2 flex shrink-0 flex-col items-center gap-1.5 text-center">
                        <WebXRPlacement
                            key={configuration.modelURL}
                            modelURL={configuration.modelURL}
                        />
                        <button
                            type="button"
                            onClick={() => setShowMobileQR((prev) => !prev)}
                            aria-expanded={showMobileQR}
                            aria-controls="mobile-qr-bottom-sheet"
                            className="
                                flex min-h-[32px] w-full items-center justify-center gap-1.5
                                rounded-full border border-[#d71920]/70 bg-white/90
                                px-4 py-1 text-[11px] font-bold text-slate-900 shadow-xs
                                transition-colors hover:bg-red-50
                                focus-visible:outline-2 focus-visible:outline-[#d71920]
                            "
                        >
                            <QrCode size={13} className="text-[#d71920]" aria-hidden="true" />
                            <span>{showMobileQR ? "Hide QR Code" : "Show QR Code"}</span>
                            <ChevronUp size={13} className="text-slate-700" aria-hidden="true" />
                        </button>
                    </div>
                </section>
            ) : device.isReady ? (
                <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1080px] flex-1 flex-col items-center justify-between gap-2 px-3 pb-2.5 pt-0.5 sm:px-6 md:grid md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:items-center md:justify-center md:gap-[clamp(2rem,5vw,6rem)] md:pb-10 md:pt-5 lg:px-8">
                    <section data-ar-anim aria-labelledby="ar-title" className="contents md:mx-auto md:block md:w-full md:max-w-[510px]">
                        <div className="order-1 shrink-0 text-center md:mb-6 md:px-4 md:text-left">
                            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#d71920] sm:text-sm">
                                Augmented Reality
                            </p>
                            <h1 id="ar-title" className="mt-0.5 text-xl font-extrabold leading-none tracking-tight text-[#101c30] sm:mt-2 md:mt-3 md:text-[clamp(1.95rem,4.2vw,4.25rem)]">
                                View in AR
                            </h1>
                            <p className="mt-0.5 text-xs font-semibold text-[#555f73] sm:mt-2 md:mt-3 md:text-xl">
                                {configuration.productId === APP_CONFIG.defaultProductId
                                    ? "Sharp BP-51C · BP-TU11"
                                    : configuration.productName}
                            </p>
                        </div>
                        {!qrExpired && (
                            <ARQRCode
                                url={pageURL}
                                expiresAt={configuration.expiresAt}
                                onExpire={handleQRExpire}
                            />
                        )}
                    </section>
                    <div data-ar-anim className="order-2 flex min-h-0 w-full flex-1 items-center justify-center px-1 py-0.5 md:order-none md:block md:flex-none md:p-0">
                        <PhonePreview
                            key={`${configuration.modelURL}-${previewRetryKey}`}
                            configuration={configuration}
                            onLoaded={handlePreviewLoaded}
                            onError={handlePreviewError}
                            hideInlineLoader={isTransitionLoaderActive}
                            showSecureWarning={!device.isSecureContext}
                        />
                        {previewError && (
                            <div className="mt-4 flex flex-col items-center gap-2 text-center">
                                <p role="alert" className="text-xs font-medium text-red-700">
                                    {previewError}
                                </p>
                                <Button
                                    icon={RotateCcw}
                                    size="compact"
                                    onClick={handleRetryPreview}
                                >
                                    Retry
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
            ) : null}

            {/* Mobile QR Code Bottom Sheet */}
            <div
                ref={qrBackdropRef}
                aria-hidden="true"
                onClick={() => setShowMobileQR(false)}
                className={`fixed inset-0 z-40 bg-slate-900/45 opacity-0 backdrop-blur-[2px] ${device.isMobile ? "" : "md:hidden"}`}
                style={{ pointerEvents: showMobileQR ? "auto" : "none" }}
            />
            <section
                ref={qrSheetRef}
                id="mobile-qr-bottom-sheet"
                aria-label="Scan QR Code"
                aria-hidden={!showMobileQR}
                className={`
                    fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[85dvh] w-full max-w-[460px]
                    overflow-y-auto rounded-t-[24px] border border-white bg-white
                    px-4 pb-4 pt-2 opacity-0
                    shadow-[0_-12px_36px_rgba(15,23,42,0.24)]
                    ${device.isMobile ? "" : "md:hidden"}
                `}
                style={{ pointerEvents: showMobileQR ? "auto" : "none" }}
            >
                <span
                    aria-hidden="true"
                    className="mx-auto mb-1.5 block h-1 w-9 rounded-full bg-slate-300/90"
                />

                <div className="relative mb-2.5 flex items-center justify-center">
                    <div className="flex items-center gap-2">
                        <ScanLine size={17} strokeWidth={2} className="text-[#d71920]" aria-hidden="true" />
                        <h2 className="text-sm font-extrabold tracking-tight text-slate-900">
                            Scan QR Code
                        </h2>
                    </div>

                    <button
                        type="button"
                        aria-label="Close QR Code panel"
                        onClick={() => setShowMobileQR(false)}
                        className="
                            absolute right-0 top-1/2 inline-flex h-7 w-7 -translate-y-1/2
                            items-center justify-center rounded-full border border-slate-200
                            bg-white text-slate-700 shadow-xs
                            hover:border-[#d71920]/40 hover:bg-red-50 hover:text-[#b8131a]
                            focus-visible:outline-2 focus-visible:outline-[#d71920]
                        "
                    >
                        <X size={14} strokeWidth={2.2} aria-hidden="true" />
                    </button>
                </div>

                {isPending ? (
                    <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
                        <LoaderCircle size={28} className="animate-spin text-[#d71920]" aria-hidden="true" />
                        <p className="text-xs font-medium text-slate-600">
                            Creating QR session…
                        </p>
                    </div>
                ) : isExpiredError || qrExpired ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
                        <p className="text-sm font-bold text-[#152336]">
                            This QR code has expired
                        </p>
                        <p className="text-xs text-slate-500">
                            This QR code session was valid for 3 minutes and has expired.
                        </p>
                    </div>
                ) : isInvalidLinkError ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
                        <p className="text-sm font-bold text-[#152336]">
                            Invalid AR link
                        </p>
                        <p className="text-xs text-slate-500">
                            This AR link is missing, altered, or no longer recognized.
                        </p>
                    </div>
                ) : isError || !configuration?.expiresAt ? (
                    <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
                        <p role="alert" className="text-xs font-medium text-red-700">
                            {error?.message || "Unable to create AR QR session."}
                        </p>
                        <Button
                            icon={RotateCcw}
                            size="compact"
                            onClick={handleRetrySession}
                        >
                            Retry
                        </Button>
                    </div>
                ) : (
                    <ARQRCode
                        url={pageURL}
                        expiresAt={configuration.expiresAt}
                        onExpire={handleQRExpire}
                        compact
                    />
                )}
            </section>
        </main>
    );
}
