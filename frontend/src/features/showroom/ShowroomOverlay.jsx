"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
    ArrowLeft,
    ArrowRight,
    MousePointer2,
    Rotate3D,
    RotateCcw,
    Settings,
    ZoomIn,
    ZoomOut,
} from "lucide-react";

import BrandLogo from "@/components/layout/BrandLogo";
import Navigation from "@/components/layout/Navigation";
import { APP_CONFIG } from "@/config/appConfig";
import ProductList from "@/features/catalogue/ProductList";
import ConfiguratorPanel from "@/features/configurator/ConfiguratorPanel";
import HotspotDetails from "@/features/hotspots/HotspotDetails";
import ConfigurationSummary from "@/features/summary/ConfigurationSummary";
import { useProducts } from "@/hooks/useProducts";
import { prepareAR } from "@/services/arService";
import { useConfigurationStore } from "@/stores/useConfigurationStore";
import { useProductStore } from "@/stores/useProductStore";
import { useShowroomStore } from "@/stores/useShowroomStore";

gsap.registerPlugin(useGSAP);

const BASE_PRICE = "$8,900";
const PRODUCT_DESCRIPTION =
    "Advanced multifunction printer with 51 color ppm and modular expandability.";

const catalogueCardClass = `
    pointer-events-auto absolute inset-x-4 bottom-5 z-20 mx-auto
    max-h-[calc(100dvh-6rem)] max-w-[420px] overflow-y-auto
    rounded-[26px] border border-white
    bg-linear-to-br from-white via-[#f5f5f8] to-[#e6e6ed]
    p-5 text-[#101b2d]
    shadow-[inset_0_2px_4px_#fff,inset_0_-4px_9px_#c9cad3,2px_3px_0_#e01920,0_20px_40px_-18px_#0f172a70]
    md:inset-x-auto md:bottom-auto md:left-12 md:top-1/2 md:mx-0
    md:w-[clamp(300px,32vw,420px)] md:-translate-y-1/2
    md:p-7 lg:left-16
`;

const redButtonClass = `
    inline-flex min-h-11 items-center justify-center gap-2 rounded-xl
    border border-[#ef6268] bg-linear-to-b from-[#ed2028] to-[#bc0b14]
    px-3 py-2 text-sm font-semibold text-white
    shadow-[inset_0_1px_1px_#ffffff70,0_3px_0_#990b12,0_7px_14px_-7px_#a30d13]
    transition-colors hover:from-[#ff333b]
    focus-visible:outline-2 focus-visible:outline-offset-4
    focus-visible:outline-[#d71920] disabled:cursor-not-allowed
    disabled:opacity-50
`;

function CatalogueEntry({ canOpen, onOpen }) {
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
                            {BASE_PRICE}
                        </dd>
                    </dl>

                    <button
                        type="button"
                        aria-label="View Sharp BP-51C overview"
                        disabled={!canOpen}
                        onClick={onOpen}
                        className={`${redButtonClass} h-12 w-12 shrink-0`}
                    >
                        <ArrowRight size={20} aria-hidden="true" />
                    </button>
                </div>
            </div>
        </section>
    );
}

function ProductOverview({ selectedAccessoryIds, onConfigure, onBack }) {
    const selected = new Set(selectedAccessoryIds);
    const paperFeed = selected.has("bp-tr12-variant")
        ? "BP TR12 Variant"
        : selected.has("bp-tr12")
            ? "BP TR12"
            : "None";

    const rows = [
        ["Selected Base Model", "BP-TU11 — Exit Tray Cabinet"],
        ["Selected Finisher", selected.has("finisher-fn15") ? "Finisher FN15" : "None"],
        ["Selected Tray", selected.has("tray-de12") ? "Tray DE12" : "None"],
        [
            "Selected Paper Box",
            selected.has("large-capacitor-lc10") ? "Large Capacitor LC10" : "None",
        ],
        ["Selected Accessories", paperFeed],
    ];

    return (
        <section
            aria-labelledby="overview-title"
            className={catalogueCardClass}
        >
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
                        {BASE_PRICE}
                    </strong>
                </p>

                <dl className="mt-4 space-y-3 border-t border-slate-300 pt-4">
                    {rows.map(([label, value]) => (
                        <div key={label}>
                            <dt className="text-sm font-semibold">{label}</dt>
                            <dd className="mt-0.5 text-sm text-slate-600">
                                {value}
                            </dd>
                        </div>
                    ))}
                </dl>

                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                    <button
                        type="button"
                        onClick={onConfigure}
                        className={redButtonClass}
                    >
                        <Settings size={15} aria-hidden="true" />
                        Configure Printer
                    </button>

                    <button
                        type="button"
                        onClick={onBack}
                        className="
                            min-h-11 rounded-xl border border-slate-200
                            bg-white px-3 py-2 text-sm font-medium
                            text-slate-700 hover:bg-slate-50
                            focus-visible:outline-2
                            focus-visible:outline-offset-4
                            focus-visible:outline-[#d71920]
                        "
                    >
                        Back to Catalogue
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
            className={`
                flex min-w-[66px] flex-col items-center justify-center gap-1
                rounded-xl border px-3 py-2.5
                shadow-[0_6px_18px_rgba(15,23,42,0.08)]
                transition-colors
                ${active
                    ? "border-[#e01920] bg-[#e01920] text-white"
                    : "border-gray-100 bg-white/95 text-gray-700 hover:bg-gray-50"
                }
            `}
        >
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
            <span className="text-[11px] font-medium leading-none">{label}</span>
        </button>
    );
}

export default function ShowroomOverlay() {
    const router = useRouter();
    const overlayRef = useRef(null);
    const [isOverviewOpen, setIsOverviewOpen] = useState(false);
    const [isPreparingAR, setIsPreparingAR] = useState(false);

    const { products } = useProducts();
    const isCatalogueOpen = useProductStore((state) => state.isCatalogueOpen);

    const configuredProductId = useConfigurationStore((state) => state.productId);
    const selectedAccessories = useConfigurationStore(
        (state) => state.selectedAccessories
    );
    const initializeConfiguration = useConfigurationStore(
        (state) => state.initializeConfiguration
    );
    const closeConfigurator = useConfigurationStore(
        (state) => state.closeConfigurator
    );
    const isSummaryOpen = useConfigurationStore((state) => state.isSummaryOpen);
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
        initializeConfiguration(product.id);
        enterProduct(product.id);
    }, [
        closeSummary,
        enterProduct,
        initializeConfiguration,
        isTransitioning,
        product,
        resetHotspots,
    ]);

    function handleBackToCatalogue() {
        closeConfigurator();
        closeSummary();
        resetHotspots();
        setIsOverviewOpen(false);
        returnToShowroom();
    }

    async function handleViewInAR() {
        if (!product || isPreparingAR) return;

        setIsPreparingAR(true);

        try {
            const configuration = await prepareAR(product.id, currentAccessoryIds);

            if (!configuration?.configurationId) {
                throw new Error("Invalid AR configuration.");
            }

            closeConfigurator();
            closeSummary();
            resetHotspots();

            router.push(`/ar/${configuration.configurationId}`);
        } catch (error) {
            console.error("AR preparation failed:", error);
        } finally {
            setIsPreparingAR(false);
        }
    }

    return (
        <div
            ref={overlayRef}
            className="pointer-events-none absolute inset-0 z-10"
        >
            <header
                className="
                    pointer-events-auto absolute inset-x-0 top-0 z-30
                    flex items-center justify-between gap-4
                    px-5 py-5 md:px-12 md:py-6
                "
            >
                <Link
                    href={APP_CONFIG.routes.home}
                    className="
                        select-none text-base font-bold
                        tracking-[-0.03em] text-[#24282e]
                        sm:text-lg md:text-[1.35rem]
                    "
                >
                    <BrandLogo />
                </Link>

                <Navigation />
            </header>

            {showOpeningView && (
                isOverviewOpen && product ? (
                    <ProductOverview
                        selectedAccessoryIds={currentAccessoryIds}
                        onConfigure={handleConfigurePrinter}
                        onBack={() => setIsOverviewOpen(false)}
                    />
                ) : (
                    <CatalogueEntry
                        canOpen={Boolean(product)}
                        onOpen={() => setIsOverviewOpen(true)}
                    />
                )
            )}

            {showProductView && (
                <>
                    <button
                        data-overlay-enter
                        type="button"
                        onClick={handleBackToCatalogue}
                        className="
                            pointer-events-auto absolute left-5 top-20 z-20
                            flex items-center gap-2 rounded-full border
                            border-gray-100 bg-white/95 px-4 py-2
                            text-xs font-medium text-gray-700
                            shadow-[0_6px_18px_rgba(15,23,42,0.08)]
                            transition-colors hover:bg-gray-50 md:left-12
                        "
                    >
                        <ArrowLeft size={14} aria-hidden="true" />
                        Back to Catalogue
                    </button>

                    {isSummaryOpen ? (
                        <div data-overlay-enter className="absolute left-5 top-32 z-20 md:left-12">
                            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#d71920]">
                                Review Configuration
                            </p>
                            <div aria-hidden="true" className="mt-1.5 h-0.5 bg-[#d71920]" />
                        </div>
                    ) : (
                        <div
                            className="
                                pointer-events-none absolute inset-y-0 left-0 z-20
                                flex w-full flex-col items-center justify-between
                                pb-[47dvh] pt-28
                                md:w-[calc(100%-430px)] md:pb-6 md:pt-[15vh]
                                lg:w-[calc(100%-480px)]
                            "
                        >
                            <h1
                                data-overlay-enter
                                className="text-center text-lg font-bold tracking-tight text-[#152336] md:text-[1.45rem]"
                            >
                                {product.id === "base-tu11" ? "BP-TU11" : product.name}
                            </h1>

                            <div
                                data-overlay-enter
                                className="pointer-events-auto flex flex-col items-center gap-2 md:gap-3"
                            >
                                <div className="flex items-center gap-2 md:gap-3">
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
                                        text-xs text-gray-600 shadow-sm md:flex
                                    "
                                >
                                    <MousePointer2 size={14} aria-hidden="true" />
                                    <span>Drag to rotate · Scroll to zoom</span>
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}

            {isTransitioning && (
                <div
                    role="status"
                    className="
                        absolute bottom-8 left-1/2 -translate-x-1/2
                        whitespace-nowrap rounded-full bg-white/95
                        px-5 py-3 text-xs text-gray-600 shadow-sm
                    "
                >
                    {mode === "product"
                        ? "Moving to product…"
                        : "Returning to catalogue…"}
                </div>
            )}

            <ProductList />

            {showProductView && !isSummaryOpen && (
                <ConfiguratorPanel product={product} />
            )}

            {showProductView && isSummaryOpen && (
                <ConfigurationSummary
                    key={product.id}
                    product={product}
                    onViewInAR={handleViewInAR}
                    isPreparingAR={isPreparingAR}
                />
            )}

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