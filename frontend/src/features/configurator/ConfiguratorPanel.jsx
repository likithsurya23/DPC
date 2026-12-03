"use client";

import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowRight, ChevronDown, RotateCcw, Settings } from "lucide-react";

import Button from "@/components/ui/Button";
import { useConfiguration } from "@/hooks/useConfiguration";
import { useConfigurationStore } from "@/stores/useConfigurationStore";
import {
    calculateConfigurationEstimate,
    formatPrice,
} from "@/utils/pricingUtils";

import AccessoryList from "./AccessoryList";
import { BaseModelThumbnail } from "./AccessoryThumbnail";

gsap.registerPlugin(useGSAP);

function AnimatedTotal({ total, currency }) {
    const text = formatPrice(total, currency);

    return (
        <div className="relative text-right">
            <span className="sr-only" role="status" aria-atomic="true">
                Estimated total: {text}
            </span>

            <span
                aria-hidden="true"
                key={text}
                className={`inline-block text-sm font-bold tabular-nums text-[#b8131a] md:text-base ${total === null ? "" : "configurator-price-flip"
                    }`}
            >
                {text}
            </span>
        </div>
    );
}

export default function ConfiguratorPanel({
    product,
    sheetState = "partial",
    onCycleSheetState,
}) {
    const isCollapsed = sheetState === "collapsed";
    const panelRef = useRef(null);
    const bodyRef = useRef(null);
    const chevronRef = useRef(null);
    const prevCollapsedRef = useRef(isCollapsed);
    const hasInitializedCollapseRef = useRef(false);
    const productId = product?.id;

    const openSummary = useConfigurationStore((state) => state.openSummary);
    const initializeConfiguration = useConfigurationStore(
        (state) => state.initializeConfiguration
    );

    const {
        productId: configuredProductId,
        availableAccessories,
        selectedAccessoryIds,
        accessoryCount,
        toggleAccessory,
        resetConfiguration,
    } = useConfiguration(productId);

    useEffect(() => {
        if (productId && configuredProductId !== productId) {
            initializeConfiguration(productId);
        }
    }, [configuredProductId, initializeConfiguration, productId]);

    useGSAP(
        () => {
            const panel = panelRef.current;

            if (
                !panel ||
                window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ) {
                return;
            }

            gsap.fromTo(
                panel,
                { autoAlpha: 0, x: 24 },
                {
                    autoAlpha: 1,
                    x: 0,
                    duration: 0.45,
                    ease: "power3.out",
                    clearProps: "opacity,visibility,transform",
                }
            );
        },
        {
            scope: panelRef,
            dependencies: [productId],
            revertOnUpdate: true,
        }
    );

    useEffect(() => {
        const handleResize = () => {
            if (window.innerWidth >= 768 && bodyRef.current) {
                gsap.set(bodyRef.current, { clearProps: "all" });
                if (chevronRef.current) {
                    gsap.set(chevronRef.current, { clearProps: "transform" });
                }
            }
        };

        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    useGSAP(
        () => {
            const body = bodyRef.current;
            const chevron = chevronRef.current;
            if (!body) return;

            if (window.innerWidth >= 768) {
                gsap.set(body, { clearProps: "all" });
                if (chevron) gsap.set(chevron, { clearProps: "transform" });
                return;
            }

            const reducedMotion = window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches;
            const targetRotation = sheetState === "partial" ? 180 : 0;

            if (!hasInitializedCollapseRef.current) {
                hasInitializedCollapseRef.current = true;
                prevCollapsedRef.current = isCollapsed;
                if (isCollapsed) {
                    gsap.set(body, {
                        height: 0,
                        autoAlpha: 0,
                        paddingTop: 0,
                        paddingBottom: 0,
                        overflow: "hidden",
                    });
                }
                if (chevron) gsap.set(chevron, { rotation: targetRotation });
                return;
            }

            const wasCollapsed = prevCollapsedRef.current;
            prevCollapsedRef.current = isCollapsed;

            if (reducedMotion) {
                if (isCollapsed) {
                    gsap.set(body, {
                        height: 0,
                        autoAlpha: 0,
                        paddingTop: 0,
                        paddingBottom: 0,
                        overflow: "hidden",
                    });
                } else {
                    gsap.set(body, { clearProps: "all" });
                }
                if (chevron) gsap.set(chevron, { rotation: targetRotation });
                return;
            }

            if (chevron) {
                gsap.to(chevron, {
                    rotation: targetRotation,
                    duration: 0.28,
                    ease: "power2.out",
                    overwrite: "auto",
                });
            }

            if (isCollapsed) {
                gsap.to(body, {
                    height: 0,
                    autoAlpha: 0,
                    paddingTop: 0,
                    paddingBottom: 0,
                    duration: 0.34,
                    ease: "power2.inOut",
                    overwrite: "auto",
                });
            } else if (wasCollapsed) {
                gsap.set(body, {
                    height: "auto",
                    autoAlpha: 1,
                    paddingTop: 4,
                    paddingBottom: 12,
                });
                const targetHeight = body.scrollHeight;
                gsap.fromTo(
                    body,
                    {
                        height: 0,
                        autoAlpha: 0,
                        paddingTop: 0,
                        paddingBottom: 0,
                    },
                    {
                        height: targetHeight,
                        autoAlpha: 1,
                        paddingTop: 4,
                        paddingBottom: 12,
                        duration: 0.36,
                        ease: "power2.out",
                        overwrite: "auto",
                        clearProps:
                            "height,paddingTop,paddingBottom,opacity,visibility",
                    }
                );
            } else {
                gsap.set(body, { clearProps: "all" });
            }
        },
        { scope: panelRef, dependencies: [isCollapsed, sheetState] }
    );

    if (!product) return null;

    const selected = availableAccessories.filter((item) =>
        selectedAccessoryIds.includes(item.id)
    );

    const { total, currency, usesSamplePricing } =
        calculateConfigurationEstimate(product, selected);

    return (
        <aside
            ref={panelRef}
            aria-label="Product configuration"
            className="
                showroom-floating-panel showroom-floating-panel--right
                pointer-events-auto z-30 flex flex-col [perspective:1000px]
            "
        >
            <div
                className="
                    showroom-panel-card-tilt
                    flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px]
                    border border-white bg-gradient-to-br from-white
                    via-[#f8f8fa] to-[#e8e9ef]
                    shadow-[inset_0_0_0_2px_#fff9,1px_2px_0_#e01920,3px_5px_0_#a0a2ab,0_16px_28px_#151a3050]
                "
            >
                <header className="shrink-0">
                    {onCycleSheetState ? (
                        <button
                            type="button"
                            onClick={onCycleSheetState}
                            aria-expanded={!isCollapsed}
                            aria-controls="configurator-options-body"
                            aria-label={
                                sheetState === "collapsed"
                                    ? "Expand Configure Printer sheet"
                                    : sheetState === "partial"
                                      ? "Fully expand Configure Printer sheet"
                                      : "Collapse Configure Printer sheet"
                            }
                            className={`
                                flex w-full flex-col px-3.5 text-left
                                focus-visible:outline-2 focus-visible:outline-offset-[-2px]
                                focus-visible:outline-[#bd101c] md:hidden
                                ${isCollapsed ? "pb-2 pt-1.5" : "pb-2 pt-2"}
                            `}
                        >
                            <span
                                aria-hidden="true"
                                className="mx-auto mb-1.5 block h-1 w-9 rounded-full bg-slate-300/90"
                            />
                            <div className="flex w-full items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2">
                                <span
                                    aria-hidden="true"
                                    className={`inline-flex shrink-0 items-center justify-center rounded-full bg-red-50 text-[#d71920] ${
                                        isCollapsed ? "h-7 w-7" : "h-8 w-8"
                                    }`}
                                >
                                    <Settings size={isCollapsed ? 15 : 17} strokeWidth={2.1} />
                                </span>
                                <div>
                                    <h2
                                        className={`font-bold leading-tight tracking-tight text-slate-900 ${
                                            isCollapsed ? "text-base" : "text-lg"
                                        }`}
                                    >
                                        Configure Printer
                                    </h2>
                                    {!isCollapsed && (
                                        <p className="text-[11px] text-slate-500">
                                            Select and customize accessories for your printer.
                                        </p>
                                    )}
                                </div>
                            </div>

                            <span
                                aria-hidden="true"
                                className={`
                                    inline-flex shrink-0 items-center justify-center
                                    rounded-full border border-slate-200/90 bg-white/90
                                    text-slate-700 shadow-sm
                                    ${isCollapsed ? "h-8 w-8" : "h-9 w-9"}
                                `}
                            >
                                <span ref={chevronRef} className="inline-flex">
                                    <ChevronDown size={isCollapsed ? 17 : 19} strokeWidth={2.2} />
                                </span>
                            </span>
                            </div>
                        </button>
                    ) : null}

                    <div
                        className={`${onCycleSheetState ? "hidden md:flex" : "flex"} items-center justify-between gap-3 px-4 pb-2 pt-3 md:px-5`}
                    >
                        <div>
                            <h2 className="text-xl font-bold tracking-tight text-slate-900">
                                Configure Printer
                            </h2>
                            <div
                                aria-hidden="true"
                                className="mt-1 h-0.5 w-8 rounded-full bg-[#d71920]"
                            />
                        </div>
                    </div>
                </header>

                <div
                    ref={bodyRef}
                    id="configurator-options-body"
                    aria-hidden={isCollapsed}
                    className={`min-h-0 overflow-hidden px-3.5 md:flex-1 md:overflow-y-auto md:px-5 md:pb-3 md:pt-1 ${
                        isCollapsed
                            ? "flex-none space-y-0 pb-0 pt-0"
                            : "flex-1 space-y-2 overflow-y-auto pb-2 pt-1 md:space-y-3"
                    }`}
                >
                    <div
                        className="
                            flex items-center gap-1.5 rounded-lg px-2.5 py-1
                            bg-gradient-to-br from-red-50 to-[#f9dfe2]
                            shadow-[inset_0_1px_0_white,0_3px_4px_#0f172a22]
                            md:gap-2 md:rounded-xl md:px-3 md:py-0
                        "
                    >
                        <BaseModelThumbnail />
                        <span className="text-xs font-bold text-slate-900 md:text-sm">
                            {product.name}
                        </span>
                    </div>

                    <AccessoryList
                        accessories={availableAccessories}
                        selectedIds={selectedAccessoryIds}
                        onToggle={toggleAccessory}
                    />
                </div>

                <footer
                    className={`border-t border-white/80 md:space-y-2 md:px-5 md:pb-3 md:pt-2 ${
                        isCollapsed
                            ? "space-y-1.5 px-3.5 pb-2 pt-1.5"
                            : "space-y-1.5 px-3.5 pb-2.5 pt-1.5"
                    }`}
                >
                    <div
                        className={
                            isCollapsed
                                ? "flex flex-col gap-1.5 min-[500px]:flex-row min-[500px]:items-center min-[500px]:justify-between min-[500px]:gap-2 md:block md:space-y-2"
                                : "space-y-2"
                        }
                    >
                        <div
                            className={`flex items-center justify-between gap-2 rounded-xl bg-[#f9dfe2] shadow-sm ${
                                isCollapsed
                                    ? "w-full px-2.5 py-1.5 min-[500px]:min-w-0 min-[500px]:flex-1 md:flex-none md:px-3 md:py-2"
                                    : "px-3 py-2"
                            }`}
                        >
                            <div className="min-w-0 shrink-0">
                                <p className="whitespace-nowrap text-xs font-bold text-slate-900">
                                    Estimated total
                                </p>
                                {usesSamplePricing && total !== null && !isCollapsed && (
                                    <p className="whitespace-nowrap text-[11px] text-slate-600">
                                        Sample pricing
                                    </p>
                                )}
                            </div>

                            <AnimatedTotal total={total} currency={currency} />
                        </div>

                        <Button
                            icon={ArrowRight}
                            onClick={openSummary}
                            className={
                                isCollapsed
                                    ? "min-h-[32px] w-full shrink-0 py-1.5 text-[11px] min-[500px]:w-auto min-[500px]:px-3 md:min-h-[44px] md:w-full md:px-4 md:py-2.5 md:text-sm"
                                    : "min-h-[34px] w-full py-1.5 text-xs md:min-h-[44px] md:py-2.5 md:text-sm"
                            }
                        >
                            Review Configuration
                        </Button>
                    </div>

                    {accessoryCount > 0 && !isCollapsed && (
                        <div className="flex justify-center">
                            <button
                                type="button"
                                onClick={resetConfiguration}
                                className="
                                    group inline-flex min-h-10 items-center gap-1.5
                                    rounded-md px-2 text-xs font-medium text-slate-600
                                    hover:bg-red-50 hover:text-[#b8131a]
                                    focus-visible:outline-2 focus-visible:outline-offset-2
                                    focus-visible:outline-[#bd101c]
                                "
                            >
                                <RotateCcw
                                    size={14}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                    className="
                                        text-[#b8131a]
                                        motion-safe:transition-transform
                                        motion-safe:group-hover:-rotate-45
                                    "
                                />
                                Reset selections
                            </button>
                        </div>
                    )}
                </footer>
            </div>
        </aside>
    );
}