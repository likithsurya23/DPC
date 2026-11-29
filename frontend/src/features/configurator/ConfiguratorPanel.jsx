"use client";

import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowRight, RotateCcw } from "lucide-react";

import Button from "@/components/ui/Button";
import { APP_CONFIG } from "@/config/appConfig";
import { useConfiguration } from "@/hooks/useConfiguration";
import { useConfigurationStore } from "@/stores/useConfigurationStore";

import AccessoryList from "./AccessoryList";
import { BaseModelThumbnail } from "./AccessoryThumbnail";

gsap.registerPlugin(useGSAP);

const samplePrices = {
    "bp-tr12": 200,
    "bp-tr12-variant": 350,
    "tray-de12": 500,
    "finisher-fn15": 1200,
    "large-capacitor-lc10": 750,
};

const currency = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
});

function AnimatedTotal({ total }) {
    const text = total === null ? "Pricing pending" : currency.format(total);

    return (
        <div className="relative text-right">
            <span className="sr-only" role="status" aria-atomic="true">
                Estimated total: {text}
            </span>

            <span
                aria-hidden="true"
                key={text}
                className={`inline-block text-base font-bold tabular-nums text-[#b8131a] ${total === null ? "" : "configurator-price-flip"
                    }`}
            >
                {text}
            </span>
        </div>
    );
}

export default function ConfiguratorPanel({ product }) {
    const panelRef = useRef(null);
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

    if (!product) return null;

    const selected = availableAccessories.filter((item) =>
        selectedAccessoryIds.includes(item.id)
    );

    const basePrice =
        product.price ??
        (productId === APP_CONFIG.defaultProductId ? 8900 : null);

    const prices = selected.map(
        (item) => item.price ?? samplePrices[item.id]
    );

    const total =
        Number.isFinite(basePrice) && prices.every(Number.isFinite)
            ? basePrice + prices.reduce((sum, price) => sum + price, 0)
            : null;

    const usesSamplePricing =
        product.price == null || selected.some((item) => item.price == null);

    return (
        <aside
            ref={panelRef}
            aria-label="Product configuration"
            className="
                pointer-events-auto absolute inset-x-4 bottom-3 z-30
                flex max-h-[58dvh] flex-col [perspective:1000px]
                md:inset-x-auto md:bottom-6 md:right-8 md:top-24
                md:max-h-none md:w-[390px] lg:right-12 lg:w-[430px]
            "
        >
            <div
                className="
                    flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px]
                    border border-white bg-gradient-to-br from-white
                    via-[#f8f8fa] to-[#e8e9ef]
                    shadow-[inset_0_0_0_2px_#fff9,1px_2px_0_#e01920,3px_5px_0_#a0a2ab,0_16px_28px_#151a3050]
                    md:[transform:rotateY(-5deg)]
                "
            >
                <header className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-3 md:px-5">
                    <div>
                        <h2 className="text-xl font-bold tracking-tight text-slate-900">
                            Configure Printer
                        </h2>
                        <div
                            aria-hidden="true"
                            className="mt-1 h-0.5 w-8 rounded-full bg-[#d71920]"
                        />
                    </div>
                </header>

                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-3 pt-1 md:px-5">
                    <div
                        className="
                            flex items-center gap-2 rounded-xl px-3
                            bg-gradient-to-br from-red-50 to-[#f9dfe2]
                            shadow-[inset_0_1px_0_white,0_3px_4px_#0f172a22]
                        "
                    >
                        <BaseModelThumbnail />
                        <span className="text-sm font-bold text-slate-900">
                            {product.name}
                        </span>
                    </div>

                    <AccessoryList
                        accessories={availableAccessories}
                        selectedIds={selectedAccessoryIds}
                        onToggle={toggleAccessory}
                    />


                </div>

                <footer className="space-y-2 border-t border-white/80 px-4 pb-3 pt-2 md:px-5">
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#f9dfe2] px-3 py-2 shadow-sm">
                        <div>
                            <p className="text-xs font-bold text-slate-900">
                                Estimated total
                            </p>
                            {usesSamplePricing && total !== null && (
                                <p className="text-[11px] text-slate-600">
                                    Sample pricing
                                </p>
                            )}
                        </div>

                        <AnimatedTotal total={total} />
                    </div>

                    <Button
                        icon={ArrowRight}
                        onClick={openSummary}
                        className="w-full"
                    >
                        Review Configuration
                    </Button>
                    {accessoryCount > 0 && (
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