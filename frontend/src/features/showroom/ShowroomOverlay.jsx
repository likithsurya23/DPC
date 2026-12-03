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
import { APP_CONFIG } from "@/config/appConfig";
import ProductList from "@/features/catalogue/ProductList";
import ConfiguratorPanel from "@/features/configurator/ConfiguratorPanel";
import HotspotDetails from "@/features/hotspots/HotspotDetails";
import ConfigurationSummary from "@/features/summary/ConfigurationSummary";
import { useProducts } from "@/hooks/useProducts";
import { normalizeARConfiguration, prepareAR } from "@/services/arService";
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
    p-4 text-[#101b2d] sm:p-5 md:p-6
    shadow-[inset_0_2px_4px_#fff,inset_0_-4px_9px_#c9cad3,2px_3px_0_#e01920,0_20px_40px_-18px_#0f172a70]
`;

const redButtonClass = getButtonClassName({
    className: "h-full w-full px-3 py-2.5 text-sm",
});

function CatalogueEntry({ canOpen, onOpen, basePriceText }) {
    return (
        <section
            aria-labelledby="catalogue-title"
            className={catalogueCardClass}
        >
            <div data-overlay-enter>
                <h1
                    id="catalogue-title"
                    className="
                        text-[clamp(1.8rem,3.2vw,3rem)] font-extrabold
                        leading-[1.04] tracking-[-0.045em]
                    "
                >
                    Virtual Product
                    <br />
                    Catalogue
                </h1>

                <div
                    aria-hidden="true"
                    className="mt-4 h-1.5 w-[4.5rem] rounded-full bg-[#e01920]"
                />

                <h2 className="mt-5 text-2xl font-extrabold tracking-tight">
                    Sharp BP-51C
                </h2>

                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {PRODUCT_DESCRIPTION}
                </p>

                <div className="mt-6 flex items-end justify-between gap-4 border-t border-slate-300 pt-4">
                    <dl>
                        <dt className="text-xs font-bold uppercase tracking-wider text-slate-600">
                            Starting price
                        </dt>
                        <dd className="mt-1 text-3xl font-extrabold tabular-nums text-[#d71920]">
                            {basePriceText}
                        </dd>
                    </dl>

                    <button
                        type="button"
                        aria-label="View Sharp BP-51C overview"
                        disabled={!canOpen}
                        onClick={onOpen}
                        className={getButtonClassName({
                            iconOnly: true,
                            className: "h-12 w-12 shrink-0",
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
        <section aria-labelledby="overview-title" className={catalogueCardClass}>
            <div data-overlay-enter>
                <h1 id="overview-title" className="text-2xl font-extrabold">
                    Overview
                </h1>

                <p className="mt-1 text-sm font-semibold text-[#152336]">
                    Sharp BP-51C
                </p>

                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {PRODUCT_DESCRIPTION}
                </p>

                <p className="mt-4 text-sm text-slate-600">
                    Base price{" "}
                    <strong className="text-xl text-[#d71920]">
                        {basePriceText}
                    </strong>
                </p>

                <dl className="mt-4 space-y-3 border-t border-slate-300 pt-4">
                    {rows.map(([label, value]) => (
                        <div key={label}>
                            <dt className="text-sm font-semibold">{label}</dt>
                            <dd className="mt-1 text-sm text-slate-600">{value}</dd>
                        </div>
                    ))}
                </dl>

                <div className="mt-5 grid items-stretch gap-2.5 sm:grid-cols-2">
                    <button
                        type="button"
                        onClick={onConfigure}
                        className={redButtonClass}
                    >
                        <Settings size={15} aria-hidden="true" />
                        <span>Configure Printer</span>
                    </button>

                    <button
                        type="button"
                        onClick={onBack}
                        className={redButtonClass}
                    >
                        <ArrowLeft size={15} aria-hidden="true" />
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
                    "min-h-11 min-w-[60px] flex-1 flex-col gap-1 px-1.5 py-1.5 sm:flex-none sm:min-w-[68px] sm:px-2.5 sm:py-2",
            })}
        >
            <Icon size={17} strokeWidth={2} aria-hidden="true" />
            <span className="text-[10.5px] font-bold leading-none sm:text-[11px]">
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
    const queryClient = useQueryClient();
    const overlayRef = useRef(null);
    const prepareAbortRef = useRef(null);
    const [isOverviewOpen, setIsOverviewOpen] = useState(false);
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

            gsap.fromTo(
                elements,
                { opacity: 0, y: 12 },
                {
                    opacity: 1,
                    y: 0,
                    duration: 0.45,
                    stagger: 0.06,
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

    useEffect(() => {
        return () => {
            if (prepareAbortRef.current) {
                prepareAbortRef.current.abort();
                prepareAbortRef.current = null;
                if (useARLoaderStore.getState().status === "preparing") {
                    useARLoaderStore.getState().dismiss();
                }
            }
        };
    }, []);

    function handleBackToCatalogue() {
        setArError("");
        closeConfigurator();
        closeSummary();
        resetHotspots();
        setIsOverviewOpen(false);
        returnToShowroom();
    }

    const handleEditFromSummary = useCallback(() => {
        setArError("");
        editConfiguration();
    }, [editConfiguration]);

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
        setIsPreparingAR(true);
        useARLoaderStore.getState().startPreparing();

        try {
            const configuration = await prepareAR(
                product.id,
                currentAccessoryIds,
                { signal: controller.signal }
            );

            if (!configuration?.configurationId) {
                throw new Error("Invalid AR configuration.");
            }

            if (controller.signal.aborted) {
                return;
            }

            const normalized = normalizeARConfiguration(configuration);
            if (normalized?.modelURL) {
                queryClient.setQueryData(
                    ["ar-configuration", configuration.configurationId],
                    normalized
                );
            }

            useARLoaderStore
                .getState()
                .startPreviewLoading(configuration.configurationId);

            router.push(`/ar/${configuration.configurationId}`);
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

    return (
        <div
            ref={overlayRef}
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
                                className="absolute left-3 top-3 z-30 max-w-[10.5rem] lg:left-12 lg:top-20 [@media(min-width:768px)_and_(orientation:landscape)]:left-10 [@media(min-width:768px)_and_(orientation:landscape)]:top-20"
                            >
                                Back to Catalogue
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
                    <ConfiguratorPanel product={product} />
                )}

                {showProductView && isSummaryOpen && (
                    <ConfigurationSummary
                        key={product.id}
                        product={product}
                        onEdit={handleEditFromSummary}
                        onViewInAR={handleViewInAR}
                        isPreparingAR={isPreparingAR}
                        arError={arError}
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