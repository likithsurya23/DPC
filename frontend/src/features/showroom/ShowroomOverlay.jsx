"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
    ArrowRight,
    MousePointer2,
    Rotate3D,
    RotateCcw,
    Settings,
    ZoomIn,
    ZoomOut,
    ArrowLeft
} from "lucide-react";

import Button, { getButtonClassName } from "@/components/ui/Button";
import BrandLogo from "@/components/layout/BrandLogo";
import Navigation from "@/components/layout/Navigation";
import { useRouteTransition } from "@/components/layout/ShowroomEntry";
import { APP_CONFIG } from "@/config/appConfig";
import ProductList from "@/features/catalogue/ProductList";
import ConfiguratorPanel from "@/features/configurator/ConfiguratorPanel";
import HotspotDetails from "@/features/hotspots/HotspotDetails";
import ConfigurationSummary from "@/features/summary/ConfigurationSummary";
import { useProducts } from "@/hooks/useProducts";
import { useConfiguration } from "@/hooks/useConfiguration";
import { warmBackend } from "@/services/api";
import {
    createARSession,
    normalizeARConfiguration,
    prepareAR,
    prepareClientAR,
} from "@/services/arService";
import { getSavedConfiguration } from "@/services/configurationService";
import { useARLoaderStore } from "@/stores/useARLoaderStore";
import { useConfigurationStore } from "@/stores/useConfigurationStore";
import { useProductStore } from "@/stores/useProductStore";
import { useShowroomStore } from "@/stores/useShowroomStore";
import {
    calculateConfigurationEstimate,
    formatPrice,
} from "@/utils/pricingUtils";

gsap.registerPlugin(useGSAP);

const PRODUCT_DESCRIPTION =
    "Advanced multifunction printer with 51 color ppm and modular expandability.";

const catalogueCardClass = `
    showroom-floating-panel showroom-floating-panel--left
    pointer-events-auto overflow-y-auto
    rounded-[24px] border border-white
    bg-linear-to-br from-white via-[#f5f5f8] to-[#e6e6ed]
    p-4 text-[#101b2d] md:p-6
    shadow-[inset_0_2px_4px_#fff,inset_0_-4px_9px_#c9cad3,2px_3px_0_#e01920,0_20px_40px_-18px_#0f172a70]
`;

function CatalogueEntry({ canOpen, onOpen, basePriceText }) {
    return (
        <section
            aria-labelledby="catalogue-title"
            className={`${catalogueCardClass} max-w-[400px] p-3.5 md:max-w-none md:p-6`}
        >
            <div data-overlay-enter>
                <div className="flex items-start justify-between gap-3 md:block">
                    <div className="min-w-0 flex-1">
                        <h1
                            id="catalogue-title"
                            className="
                                text-base font-extrabold leading-tight tracking-[-0.03em]
                                md:text-[clamp(1.8rem,3.2vw,3rem)] md:leading-[1.04] md:tracking-[-0.045em]
                            "
                        >
                            Virtual Product{" "}
                            <br className="hidden md:inline" />
                            Catalogue
                        </h1>

                        <div
                            aria-hidden="true"
                            className="mt-1.5 h-1 w-10 rounded-full bg-[#e01920] md:mt-4 md:h-1.5 md:w-[4.5rem]"
                        />

                        <h2 className="mt-2 text-sm font-extrabold tracking-tight md:mt-5 md:text-2xl">
                            Sharp BP-51C
                        </h2>

                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-600 md:mt-2 md:line-clamp-none md:text-sm md:leading-relaxed">
                            {PRODUCT_DESCRIPTION}
                        </p>
                    </div>

                </div>

                <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-slate-300 pt-2.5 md:mt-6 md:items-end md:gap-4 md:pt-4">
                    <dl>
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-600 md:text-xs">
                            Starting price
                        </dt>
                        <dd className="mt-0.5 text-xl font-extrabold leading-none tabular-nums text-[#d71920] md:mt-1 md:text-3xl md:leading-normal">
                            {basePriceText}
                        </dd>
                    </dl>

                    <button
                        type="button"
                        aria-label="Explore Sharp BP-51C"
                        disabled={!canOpen}
                        onClick={onOpen}
                        className={getButtonClassName({
                            size: "compact",
                            className: "shrink-0 gap-1.5 px-3 py-1.5 text-xs font-bold md:hidden",
                        })}
                    >
                        <span>Explore</span>
                        <ArrowRight size={14} aria-hidden="true" />
                    </button>

                    <button
                        type="button"
                        aria-label="View Sharp BP-51C overview"
                        disabled={!canOpen}
                        onClick={onOpen}
                        className={getButtonClassName({
                            iconOnly: true,
                            className: "hidden h-12 w-12 shrink-0 md:inline-flex",
                        })}
                    >
                        <ArrowRight size={20} aria-hidden="true" />
                    </button>
                </div>
            </div>
        </section>
    );
}

function ProductOverview({ onConfigure, onBack, basePriceText }) {
    const rows = [
        ["Selected Base Model", "BP-TU11 — Exit Tray Cabinet"],
        ["Selected Finisher", "None"],
        ["Selected Tray", "None"],
        ["Selected Paper Box", "None"],
        ["Selected Accessories", "None"],
    ];

    return (
        <section
            aria-labelledby="overview-title"
            className={`${catalogueCardClass} max-w-[380px] md:max-w-none`}
        >
            <div data-overlay-enter>
                <h1
                    id="overview-title"
                    className="text-xl font-extrabold tracking-tight text-[#101b2d] md:text-2xl"
                >
                    Overview
                </h1>

                <p className="mt-1 text-[15px] font-extrabold text-[#101b2d] md:mt-1 md:text-sm md:font-semibold md:text-[#152336]">
                    Sharp BP-51C
                </p>

                <p className="mt-1 text-xs leading-snug text-slate-600 md:mt-2 md:text-sm md:leading-relaxed">
                    {PRODUCT_DESCRIPTION}
                </p>

                <p className="mt-2.5 flex items-baseline gap-2 text-xs text-slate-600 md:mt-4 md:text-sm">
                    <span>Base price</span>
                    <strong className="text-lg font-extrabold leading-none tabular-nums text-[#d71920] md:text-xl">
                        {basePriceText}
                    </strong>
                </p>

                <dl className="mt-3 divide-y divide-slate-200/80 border-t border-slate-200/90 md:mt-4 md:space-y-3 md:divide-y-0 md:border-slate-300 md:pt-4">
                    {rows.map(([label, value]) => (
                        <div
                            key={label}
                            className="py-1.5 first:pt-2 last:pb-0.5 md:py-0 md:first:pt-0 md:last:pb-0"
                        >
                            <dt className="text-xs font-bold text-[#101b2d] md:text-sm md:font-semibold">
                                {label}
                            </dt>
                            <dd className="mt-0.5 text-xs text-slate-500 md:mt-1 md:text-sm md:text-slate-600">
                                {value}
                            </dd>
                        </div>
                    ))}
                </dl>

                <div className="mt-3.5 grid grid-cols-1 items-stretch gap-2 md:mt-5 md:grid-cols-2 md:gap-2.5">
                    <button
                        type="button"
                        onClick={onConfigure}
                        className={getButtonClassName({
                            className:
                                "min-h-[34px] w-full rounded-lg px-3 py-1.5 text-xs font-bold md:min-h-0 md:rounded-[12px] md:px-3 md:py-2.5 md:text-sm",
                        })}
                    >
                        <Settings size={14} aria-hidden="true" />
                        <span>Configure Printer</span>
                    </button>

                    <button
                        type="button"
                        onClick={onBack}
                        className={getButtonClassName({
                            className:
                                "min-h-[34px] w-full rounded-lg px-3 py-1.5 text-xs font-bold md:min-h-0 md:rounded-[12px] md:px-3 md:py-2.5 md:text-sm",
                        })}
                    >
                        <ArrowLeft size={14} aria-hidden="true" />
                        <span>Back</span>
                    </button>
                </div>
            </div>
        </section>
    );
}

function ProductControlButton({
    icon: Icon,
    label,
    onClick,
    active = false,
    pressed,
}) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={pressed}
            onClick={onClick}
            className={getButtonClassName({
                size: "compact",
                active,
                className:
                    "min-h-[34px] min-w-[48px] flex-1 flex-col gap-0.5 px-1 py-1 md:min-h-11 md:flex-none md:min-w-[68px] md:gap-1 md:px-2.5 md:py-2",
            })}
        >
            <Icon size={13} strokeWidth={2} aria-hidden="true" className="md:h-[17px] md:w-[17px]" />
            <span className="text-[9.5px] font-bold leading-none md:text-[11px]">
                {label}
            </span>
        </button>
    );
}

function SavedConfigurationHydrator({ onLoadError }) {
    const searchParams = useSearchParams();
    const configurationId = searchParams.get("configuration");
    const hydratedIdRef = useRef(null);

    useEffect(() => {
        if (!configurationId || hydratedIdRef.current === configurationId) {
            return;
        }

        const controller = new AbortController();

        getSavedConfiguration(configurationId, { signal: controller.signal })
            .then((saved) => {
                if (controller.signal.aborted) return;

                hydratedIdRef.current = configurationId;
                onLoadError("");

                useProductStore.getState().closeCatalogue();
                useConfigurationStore.setState({
                    productId: saved.productId,
                    selectedAccessories: Array.isArray(saved.accessoryIds)
                        ? saved.accessoryIds
                        : [],
                    isConfiguratorOpen: false,
                    isSummaryOpen: true,
                });
                useShowroomStore.setState({
                    mode: "product",
                    selectedProduct: saved.productId,
                    isTransitioning: false,
                    autoRotate: false,
                    cameraCommand: null,
                    showHotspots: false,
                    selectedHotspot: null,
                });
            })
            .catch((error) => {
                if (error?.name === "AbortError" || controller.signal.aborted) {
                    return;
                }
                console.error("Failed to load saved configuration:", error);
                onLoadError(
                    error?.message || "Saved configuration could not be loaded."
                );
            });

        return () => controller.abort();
    }, [configurationId, onLoadError]);

    return null;
}

export default function ShowroomOverlay({ canvas = null }) {
    const router = useRouter();
    const routeTransition = useRouteTransition();
    const queryClient = useQueryClient();
    const overlayRef = useRef(null);
    const prepareAbortRef = useRef(null);
    const [isOverviewOpen, setIsOverviewOpen] = useState(false);
    const [isConfiguratorExpanded, setIsConfiguratorExpanded] = useState(false);
    const [isSummaryExpanded, setIsSummaryExpanded] = useState(false);
    const [isPreparingAR, setIsPreparingAR] = useState(false);
    const [arError, setArError] = useState("");
    const [savedConfigError, setSavedConfigError] = useState("");

    const { products } = useProducts();
    const isCatalogueOpen = useProductStore((state) => state.isCatalogueOpen);

    const configuredProductId = useConfigurationStore((state) => state.productId);
    const selectedAccessories = useConfigurationStore(
        (state) => state.selectedAccessories
    );
    const resetConfiguration = useConfigurationStore((state) => state.resetConfiguration);
    const initializeConfiguration = useConfigurationStore(
        (state) => state.initializeConfiguration
    );
    const closeConfigurator = useConfigurationStore(
        (state) => state.closeConfigurator
    );
    const isSummaryOpen = useConfigurationStore((state) => state.isSummaryOpen);
    const arNotice = useConfigurationStore((state) => state.arNotice);
    const setARNotice = useConfigurationStore((state) => state.setARNotice);
    const editConfiguration = useConfigurationStore((state) => state.editConfiguration);
    const closeSummary = useConfigurationStore((state) => state.closeSummary);

    const {
        mode,
        selectedProduct,
        isTransitioning,
        autoRotate,
        enterProduct,
        returnToShowroom,
        toggleAutoRotate,
        zoomIn,
        zoomOut,
        resetCamera,
        showHotspots,
        selectedHotspot,
        resetHotspots,
    } = useShowroomStore();

    const product =
        products.find((item) => item.id === selectedProduct) || products[0];

    const { selectedAccessoryModels: activeAccessoryModels } = useConfiguration(
        product?.id
    );

    const baseEstimate = calculateConfigurationEstimate(product, []);
    const basePriceText = formatPrice(
        baseEstimate.basePrice,
        baseEstimate.currency,
        Number.isInteger(baseEstimate.basePrice)
            ? { maximumFractionDigits: 0 }
            : {}
    );

    const currentAccessoryIds =
        product && configuredProductId === product.id ? selectedAccessories : [];

    const showOpeningView =
        mode === "showroom" && !isTransitioning && !isCatalogueOpen;

    const showProductView =
        mode === "product" && Boolean(product) && !isTransitioning && !isCatalogueOpen;

    useGSAP(
        () => {
            const overlay = overlayRef.current;

            if (
                !overlay ||
                window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ) {
                return;
            }

            const elements = overlay.querySelectorAll("[data-overlay-enter]");
            if (!elements.length) return;

            gsap.killTweensOf(elements);
            gsap.fromTo(
                elements,
                { opacity: 0, y: 10 },
                {
                    opacity: 1,
                    y: 0,
                    duration: 0.34,
                    stagger: 0.04,
                    ease: "power3.out",
                    clearProps: "opacity,transform",
                }
            );
        },
        {
            scope: overlayRef,
            dependencies: [
                mode,
                isOverviewOpen,
                isTransitioning,
                isSummaryOpen,
                isCatalogueOpen,
            ],
            revertOnUpdate: true,
        }
    );

    const handleConfigurePrinter = useCallback(() => {
        if (!product || isTransitioning) return;

        setIsOverviewOpen(false);
        setIsConfiguratorExpanded(false);
        setIsSummaryExpanded(false);
        resetHotspots();
        closeSummary();
        resetConfiguration();
        initializeConfiguration(product.id);
        enterProduct(product.id);
    }, [
        closeSummary,
        enterProduct,
        initializeConfiguration,
        resetConfiguration,
        isTransitioning,
        product,
        resetHotspots,
    ]);

    const cancelPendingARPreparation = useCallback(() => {
        if (prepareAbortRef.current) {
            prepareAbortRef.current.abort();
            prepareAbortRef.current = null;
        }
        if (useARLoaderStore.getState().status === "preparing") {
            useARLoaderStore.getState().dismiss();
        }
        setIsPreparingAR(false);
    }, []);

    useEffect(() => {
        if (isSummaryOpen) {
            warmBackend();
            routeTransition?.prefetch?.(`${APP_CONFIG.routes.ar}/preview`);
        }
    }, [isSummaryOpen, routeTransition]);

    useEffect(() => {
        return () => {
            cancelPendingARPreparation();
        };
    }, [cancelPendingARPreparation]);

    function handleBackToCatalogue() {
        cancelPendingARPreparation();
        setArError("");
        setARNotice("");
        closeConfigurator();
        closeSummary();
        resetHotspots();
        setIsOverviewOpen(false);
        setIsConfiguratorExpanded(false);
        setIsSummaryExpanded(false);
        returnToShowroom();
    }

    const handleEditFromSummary = useCallback(() => {
        cancelPendingARPreparation();
        setArError("");
        setARNotice("");
        setIsConfiguratorExpanded(false);
        setIsSummaryExpanded(false);
        editConfiguration();
    }, [cancelPendingARPreparation, editConfiguration, setARNotice]);

    async function handleViewInAR() {
        if (
            !product ||
            isPreparingAR ||
            useARLoaderStore.getState().active
        ) {
            return;
        }

        const controller = new AbortController();
        prepareAbortRef.current = controller;

        setArError("");
        setARNotice("");
        setIsPreparingAR(true);
        useARLoaderStore.getState().startPreparing();

        try {
            let configuration = null;

            if (APP_CONFIG.ar.clientSideExport) {
                const [clientResult, backendResult] = await Promise.allSettled([
                    prepareClientAR({
                        product,
                        accessories: activeAccessoryModels,
                        accessoryIds: currentAccessoryIds,
                        signal: controller.signal,
                    }),
                    prepareAR(product.id, currentAccessoryIds, {
                        signal: controller.signal,
                        issueSession: true,
                    }),
                ]);

                if (controller.signal.aborted) {
                    return;
                }

                if (clientResult.status === "fulfilled") {
                    const clientConfig = clientResult.value;
                    if (backendResult.status === "fulfilled" && backendResult.value?.token) {
                        let backendSession = backendResult.value;
                        const expiresMs = backendSession.syncedExpiresAt
                            ? new Date(backendSession.syncedExpiresAt).getTime()
                            : NaN;
                        if (Number.isFinite(expiresMs) && Date.now() + 10_000 >= expiresMs) {
                            try {
                                backendSession = await createARSession(
                                    backendSession.configurationId,
                                    {
                                        productId: product.id,
                                        accessoryIds: currentAccessoryIds,
                                        signal: controller.signal,
                                    }
                                );
                            } catch {
                                backendSession = null;
                            }
                        }

                        if (backendSession?.token) {
                            configuration = {
                                ...backendSession,
                                modelURL: clientConfig.modelURL,
                                iosURL: backendSession.iosURL || clientConfig.iosURL,
                                isClientExport: true,
                            };
                        } else {
                            configuration = clientConfig;
                        }
                    } else {
                        configuration = clientConfig;
                    }
                } else if (backendResult.status === "fulfilled") {
                    console.warn(
                        "[AR] Client-side GLB export failed, falling back to backend:",
                        clientResult.reason
                    );
                    configuration = backendResult.value;
                } else {
                    throw clientResult.reason || backendResult.reason;
                }
            }

            if (!configuration) {
                const prepared = await prepareAR(
                    product.id,
                    currentAccessoryIds,
                    { signal: controller.signal, issueSession: true }
                );
                configuration = prepared?.token
                    ? prepared
                    : await createARSession(prepared.configurationId, {
                          productId: product.id,
                          accessoryIds: currentAccessoryIds,
                          signal: controller.signal,
                      });
            }

            if (!configuration?.configurationId || !configuration?.modelURL) {
                throw new Error("Invalid AR configuration.");
            }

            if (controller.signal.aborted) {
                return;
            }

            try {
                window.sessionStorage.setItem(
                    "dpc:active-ar-config",
                    JSON.stringify({
                        productId: product.id,
                        accessoryIds: currentAccessoryIds,
                    })
                );
            } catch {
                // Ignore storage unavailability
            }

            const normalized = normalizeARConfiguration(configuration);
            const routeKey = configuration.token || configuration.configurationId;

            useARLoaderStore
                .getState()
                .startPreviewLoading(routeKey, {
                    ...configuration,
                    ...normalized,
                });

            router.push(`${APP_CONFIG.routes.ar}/${encodeURIComponent(routeKey)}`);
        } catch (error) {
            if (error?.name === "AbortError" || controller.signal.aborted) {
                return;
            }
            console.error("AR preparation failed:", error);
            useARLoaderStore.getState().dismiss();
            setArError(
                error?.message ||
                "Unable to prepare AR preview. Please try again."
            );
        } finally {
            if (prepareAbortRef.current === controller) {
                prepareAbortRef.current = null;
            }
            setIsPreparingAR(false);
        }
    }

    const activeSheetState = showProductView
        ? (isSummaryOpen ? isSummaryExpanded : isConfiguratorExpanded)
            ? "full"
            : "collapsed"
        : "none";

    return (
        <div
            ref={overlayRef}
            data-showroom-mode={mode}
            data-sheet-state={activeSheetState}
            className="showroom-shell"
        >
            <Suspense fallback={null}>
                <SavedConfigurationHydrator onLoadError={setSavedConfigError} />
            </Suspense>

            {savedConfigError && (
                <div
                    role="alert"
                    className="pointer-events-auto fixed left-1/2 top-16 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/95 px-4 py-2 text-xs font-medium text-red-700 shadow-sm md:top-24"
                >
                    <span>{savedConfigError}</span>
                    <button
                        type="button"
                        onClick={() => setSavedConfigError("")}
                        className="rounded px-2 py-1 font-bold underline focus-visible:outline-2 focus-visible:outline-[#d71920]"
                    >
                        Dismiss
                    </button>
                </div>
            )}

            <header className="showroom-header">
                <Link
                    href={APP_CONFIG.routes.home}
                    onClick={(event) => {
                        if (routeTransition?.navigate) {
                            event.preventDefault();
                            routeTransition.navigate(APP_CONFIG.routes.home);
                        }
                    }}
                    onMouseEnter={() =>
                        routeTransition?.prefetch?.(APP_CONFIG.routes.home)
                    }
                    className="
                        pointer-events-auto min-w-0 truncate rounded-sm select-none
                        text-[13px] font-bold tracking-[-0.03em] text-[#24282e]
                        focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d71920]
                        min-[375px]:text-[15px] sm:text-lg md:text-[1.35rem]
                    "
                >
                    <BrandLogo />
                </Link>

                <div className="pointer-events-auto shrink-0">
                    <Navigation />
                </div>
            </header>

            <div className="showroom-preview-stage">
                <div className="showroom-canvas-box">
                    {canvas}

                    {showProductView && (
                        <>
                            <Button
                                data-overlay-enter
                                icon={ArrowLeft}
                                size="compact"
                                onClick={handleBackToCatalogue}
                                className="absolute left-3 top-3 z-30 max-w-[8.5rem] md:max-w-[10.5rem] lg:left-12 lg:top-20 [@media(min-width:768px)_and_(orientation:landscape)]:left-10 [@media(min-width:768px)_and_(orientation:landscape)]:top-20"
                            >
                                Back
                            </Button>

                            {!isSummaryOpen && (
                                <h1
                                    data-overlay-enter
                                    className="
                                        pointer-events-none absolute right-3 top-4 z-20
                                        text-right text-sm font-bold tracking-tight text-[#152336]
                                        sm:text-base
                                        lg:right-auto lg:left-0 lg:top-[14vh] lg:w-[calc(100%-480px)] lg:text-center lg:text-[1.45rem]
                                        [@media(min-width:768px)_and_(orientation:landscape)]:right-auto
                                        [@media(min-width:768px)_and_(orientation:landscape)]:left-0
                                        [@media(min-width:768px)_and_(orientation:landscape)]:top-[14vh]
                                        [@media(min-width:768px)_and_(orientation:landscape)]:w-[calc(100%-410px)]
                                        [@media(min-width:768px)_and_(orientation:landscape)]:text-center
                                        [@media(min-width:768px)_and_(orientation:landscape)]:text-[1.3rem]
                                    "
                                >
                                    {product.id === "base-tu11" ? "BP-TU11" : product.name}
                                </h1>
                            )}
                        </>
                    )}

                    {isTransitioning && (
                        <div
                            role="status"
                            className="
                                pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2
                                whitespace-nowrap rounded-full bg-white/95
                                px-4 py-2 text-xs text-gray-600 shadow-sm md:bottom-8 md:px-5 md:py-3
                            "
                        >
                            {mode === "product"
                                ? "Moving to product…"
                                : "Returning to catalogue…"}
                        </div>
                    )}
                </div>

                {showProductView && !isSummaryOpen && (
                    <div data-overlay-enter className="showroom-controls-bar">
                        <div className="pointer-events-auto flex w-full max-w-[330px] items-center justify-center gap-1.5 sm:w-auto sm:max-w-none sm:gap-2.5">
                            <ProductControlButton
                                icon={Rotate3D}
                                label="Rotate"
                                onClick={toggleAutoRotate}
                                active={autoRotate}
                                pressed={autoRotate}
                            />
                            <ProductControlButton icon={ZoomIn} label="Zoom In" onClick={zoomIn} />
                            <ProductControlButton icon={ZoomOut} label="Zoom Out" onClick={zoomOut} />
                            <ProductControlButton icon={RotateCcw} label="Reset" onClick={resetCamera} />
                        </div>

                        <div
                            className="
                                hidden items-center gap-2 rounded-full
                                border border-gray-100 bg-white/95 px-5 py-2
                                text-xs text-gray-600 shadow-sm
                                [@media(min-width:1024px),(min-width:768px)_and_(orientation:landscape)]:flex
                            "
                        >
                            <MousePointer2 size={14} aria-hidden="true" />
                            <span>Drag to rotate · Scroll to zoom</span>
                        </div>
                    </div>
                )}
            </div>

            <div className="showroom-panel-slot">
                {showOpeningView && (
                    isOverviewOpen && product ? (
                        <ProductOverview
                            onConfigure={handleConfigurePrinter}
                            onBack={() => setIsOverviewOpen(false)}
                            basePriceText={basePriceText}
                        />
                    ) : (
                        <CatalogueEntry
                            canOpen={Boolean(product)}
                            onOpen={() => setIsOverviewOpen(true)}
                            basePriceText={basePriceText}
                        />
                    )
                )}

                {showProductView && !isSummaryOpen && (
                    <ConfiguratorPanel
                        product={product}
                        isExpanded={isConfiguratorExpanded}
                        onToggleExpanded={() =>
                            setIsConfiguratorExpanded((prev) => !prev)
                        }
                        onSetExpanded={setIsConfiguratorExpanded}
                        onReviewConfiguration={() => setIsSummaryExpanded(false)}
                    />
                )}

                {showProductView && isSummaryOpen && (
                    <ConfigurationSummary
                        key={product.id}
                        product={product}
                        onEdit={handleEditFromSummary}
                        onViewInAR={handleViewInAR}
                        isPreparingAR={isPreparingAR}
                        arError={arError || arNotice}
                        isExpanded={isSummaryExpanded}
                        onToggleExpanded={() =>
                            setIsSummaryExpanded((prev) => !prev)
                        }
                        onSetExpanded={setIsSummaryExpanded}
                    />
                )}
            </div>

            <ProductList />

            {showProductView &&
                !isSummaryOpen &&
                showHotspots &&
                selectedHotspot &&
                (product.supportsHotspots || product.id === APP_CONFIG.defaultProductId) && (
                    <HotspotDetails />
                )}
        </div>
    );
}