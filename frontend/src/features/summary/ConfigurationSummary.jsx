"use client";

import { useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
    Box,
    Check,
    Copy,
    ExternalLink,
    LoaderCircle,
    Share2,
    SlidersHorizontal,
    Smartphone,
} from "lucide-react";

import { APP_CONFIG } from "@/config/appConfig";
import { ACCESSORIES } from "@/config/showroomConfig";
import { saveConfiguration } from "@/services/configurationService";
import { useConfigurationStore } from "@/stores/useConfigurationStore";
import AccessoryThumbnail, {
    BaseModelThumbnail,
} from "@/features/configurator/AccessoryThumbnail";

gsap.registerPlugin(useGSAP);

const usd = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
});

const sampleAccessoryPrices = {
    "bp-tr12": 200,
    "bp-tr12-variant": 350,
    "finisher-fn15": 1200,
    "large-capacitor-lc10": 750,
    "tray-de12": 500,
};

const raisedRow =
    "flex min-h-12 items-center gap-3 rounded-xl border border-white px-3 py-1.5 " +
    "shadow-[inset_0_1px_0_white,0_2px_0_#c9c9d1,0_4px_7px_#18203324]";

const button =
    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border " +
    "px-2 py-2 text-center text-xs font-semibold leading-tight transition " +
    "active:translate-y-px disabled:opacity-50 focus-visible:outline-2 " +
    "focus-visible:outline-offset-2 focus-visible:outline-[#d71920]";

const secondaryButton =
    button +
    " border-white bg-gradient-to-b from-white to-[#ededf1] text-slate-900 " +
    "shadow-[inset_0_1px_0_white,0_2px_0_#c5c6ce,0_4px_7px_#18203325] " +
    "hover:brightness-105";

const primaryButton =
    button +
    " border-[#b7131b] bg-gradient-to-b from-[#ef233c] to-[#a90b20] text-white " +
    "shadow-[inset_0_1px_0_#ffffff70,0_2px_0_#790b16,0_4px_7px_#9c102c45] " +
    "hover:brightness-110";

function formatPrice(price) {
    return Number.isFinite(price) ? usd.format(price) : "Pricing pending";
}

export default function ConfigurationSummary({
    product,
    onViewInAR,
    isPreparingAR = false,
}) {
    const panelRef = useRef(null);
    const [isSaving, setIsSaving] = useState(false);
    const [sharedConfiguration, setSharedConfiguration] = useState(null);
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState("");

    const isSummaryOpen = useConfigurationStore((state) => state.isSummaryOpen);
    const configuredProductId = useConfigurationStore((state) => state.productId);
    const selectedAccessories = useConfigurationStore(
        (state) => state.selectedAccessories
    );
    const initializeConfiguration = useConfigurationStore(
        (state) => state.initializeConfiguration
    );

    useGSAP(
        () => {
            const panel = panelRef.current;
            if (
                !panel ||
                window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ) {
                return;
            }

            const items = panel.querySelectorAll("[data-summary-item]");
            const timeline = gsap.timeline();

            timeline.fromTo(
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

            if (items.length > 0) {
                timeline.fromTo(
                    items,
                    { autoAlpha: 0, y: 10 },
                    {
                        autoAlpha: 1,
                        y: 0,
                        duration: 0.35,
                        stagger: 0.05,
                        ease: "power2.out",
                        clearProps: "opacity,visibility,transform",
                    },
                    0.14
                );
            }
        },
        {
            scope: panelRef,
            dependencies: [isSummaryOpen, product?.id],
            revertOnUpdate: true,
        }
    );

    if (!isSummaryOpen || !product) return null;

    const accessoryIds =
        configuredProductId === product.id ? selectedAccessories : [];

    const catalogueAccessories = new Map(
        (product.accessories ?? []).map((accessory) => [accessory.id, accessory])
    );

    const configuredAccessories = ACCESSORIES
        .filter((accessory) => accessoryIds.includes(accessory.id))
        .map((accessory) => ({
            ...accessory,
            ...catalogueAccessories.get(accessory.id),
        }));

    const basePrice =
        product.price ??
        (product.id === APP_CONFIG.defaultProductId ? 8900 : null);

    const accessoryPrices = accessoryIds.map((id) => {
        const accessory = configuredAccessories.find((item) => item.id === id);
        return accessory?.price ?? sampleAccessoryPrices[id];
    });

    const accessorySubtotal = accessoryPrices.every(Number.isFinite)
        ? accessoryPrices.reduce((sum, price) => sum + price, 0)
        : null;

    const total =
        Number.isFinite(basePrice) && accessorySubtotal !== null
            ? basePrice + accessorySubtotal
            : null;

    const totalText = formatPrice(total);
    const usesSamplePricing =
        product.price == null ||
        configuredAccessories.some((accessory) => accessory.price == null);

    const signature = JSON.stringify([product.id, accessoryIds]);
    const sharedURL =
        sharedConfiguration?.signature === signature
            ? sharedConfiguration.url
            : "";

    const actionsDisabled = isSaving || isPreparingAR;

    async function handleShare() {
        if (actionsDisabled) return;

        setIsSaving(true);
        setSharedConfiguration(null);
        setCopied(false);
        setError("");

        try {
            const configuration = await saveConfiguration(product.id, accessoryIds);
            if (!configuration?.shareURL) {
                throw new Error("Missing configuration link.");
            }
            setSharedConfiguration({ signature, url: configuration.shareURL });
        } catch (err) {
            console.error("Configuration saving failed:", err);
            setError("Unable to save configuration. Please try again.");
        } finally {
            setIsSaving(false);
        }
    }

    async function handleCopy() {
        try {
            await navigator.clipboard.writeText(sharedURL);
            setCopied(true);
            setError("");
        } catch {
            setError("Unable to copy automatically. Select and copy the link below.");
        }
    }

    function handleEdit() {
        setSharedConfiguration(null);
        setCopied(false);
        setError("");
        initializeConfiguration(product.id);
    }

    return (
        <aside
            ref={panelRef}
            aria-label="Configuration summary"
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
                <header className="flex shrink-0 items-center gap-2 px-4 pb-3 pt-4 md:px-5">
                    <Box size={20} className="shrink-0 text-[#d71920]" aria-hidden="true" />
                    <h2 className="text-lg font-bold tracking-tight text-slate-900">
                        Configuration Summary
                    </h2>
                </header>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4 md:px-5">
                    <section data-summary-item>
                        <h3 className="mb-2 text-xs font-bold text-slate-900">
                            Base Product
                        </h3>
                        <div className={`${raisedRow} bg-gradient-to-br from-red-50 to-[#f9dfe5]`}>
                            <BaseModelThumbnail />
                            <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900">
                                    {product.name}
                                </p>
                                {product.description && (
                                    <p className="text-xs text-slate-600">
                                        {product.description}
                                    </p>
                                )}
                            </div>
                        </div>
                    </section>

                    <section data-summary-item>
                        <h3 className="mb-2 text-xs font-bold text-slate-900">
                            Selected Accessories ({configuredAccessories.length})
                        </h3>
                        {configuredAccessories.length > 0 ? (
                            <ul className="space-y-2">
                                {configuredAccessories.map((accessory) => (
                                    <li
                                        key={accessory.id}
                                        className={`${raisedRow} bg-gradient-to-br from-white to-[#ececf0]`}
                                    >
                                        <AccessoryThumbnail accessoryId={accessory.id} />
                                        <span className="min-w-0 text-sm font-semibold text-slate-900">
                                            {accessory.name}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="rounded-xl border border-dashed border-slate-300 p-3 text-sm text-slate-600">
                                No accessories selected.
                            </p>
                        )}
                    </section>

                    <section
                        data-summary-item
                        aria-label="Price breakdown"
                        className="space-y-3 rounded-2xl border border-white bg-white/60 p-3"
                    >
                        <dl className="space-y-2 text-sm">
                            <div className="flex justify-between gap-3">
                                <dt className="font-semibold text-slate-900">Base price</dt>
                                <dd className="font-semibold tabular-nums text-[#b8131a]">
                                    {formatPrice(basePrice)}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-3">
                                <dt className="font-semibold text-slate-900">
                                    Accessories subtotal
                                </dt>
                                <dd className="font-semibold tabular-nums text-[#b8131a]">
                                    {formatPrice(accessorySubtotal)}
                                </dd>
                            </div>
                        </dl>

                        <div className="border-t border-slate-200 pt-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-gradient-to-br from-white to-[#f9dfe5] px-3 py-2.5 shadow-[inset_0_1px_0_white,0_2px_0_#e7a0ab,0_4px_7px_#b8131a25]">
                                <div>
                                    <p className="text-sm font-bold text-slate-900">
                                        Estimated total
                                    </p>
                                    {usesSamplePricing && total !== null && (
                                        <p className="text-xs text-slate-600">Sample pricing</p>
                                    )}
                                </div>

                                <span className="sr-only" role="status" aria-atomic="true">
                                    Estimated total: {totalText}
                                </span>
                                <span
                                    key={totalText}
                                    aria-hidden="true"
                                    className={`inline-block text-xl font-bold tabular-nums text-[#b8131a] ${total === null ? "" : "configurator-price-flip"
                                        }`}
                                >
                                    {totalText}
                                </span>
                            </div>
                        </div>
                    </section>

                    {sharedURL && (
                        <section className="space-y-2 rounded-xl border border-white bg-white/70 p-3">
                            <p role="status" className="text-xs font-semibold text-slate-800">
                                Configuration link generated
                            </p>
                            <input
                                type="text"
                                readOnly
                                value={sharedURL}
                                aria-label="Configuration link"
                                onFocus={(event) => event.currentTarget.select()}
                                className="w-full rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-700"
                            />
                            <div className="grid grid-cols-2 gap-2">
                                <button type="button" onClick={handleCopy} className={secondaryButton}>
                                    {copied ? <Check size={14} /> : <Copy size={14} />}
                                    {copied ? "Copied" : "Copy Link"}
                                </button>
                                <a
                                    href={sharedURL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={secondaryButton}
                                >
                                    <ExternalLink size={14} aria-hidden="true" />
                                    Open
                                </a>
                            </div>
                        </section>
                    )}

                    {error && (
                        <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
                            {error}
                        </p>
                    )}
                </div>

                <footer className="grid shrink-0 grid-cols-3 gap-2 border-t border-white/80 px-4 pb-4 pt-3 md:px-5">
                    <button
                        type="button"
                        onClick={handleEdit}
                        disabled={actionsDisabled}
                        className={secondaryButton}
                    >
                        <SlidersHorizontal size={15} className="shrink-0" aria-hidden="true" />
                        <span>Edit Configuration</span>
                    </button>

                    <button
                        type="button"
                        onClick={onViewInAR}
                        disabled={actionsDisabled}
                        className={primaryButton}
                    >
                        {isPreparingAR ? (
                            <LoaderCircle size={15} className="shrink-0 animate-spin" aria-hidden="true" />
                        ) : (
                            <Smartphone size={15} className="shrink-0" aria-hidden="true" />
                        )}
                        <span>{isPreparingAR ? "Preparing AR…" : "View in AR"}</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleShare}
                        disabled={actionsDisabled}
                        className={secondaryButton}
                    >
                        {isSaving ? (
                            <LoaderCircle size={15} className="shrink-0 animate-spin" aria-hidden="true" />
                        ) : (
                            <Share2 size={15} className="shrink-0" aria-hidden="true" />
                        )}
                        <span>{isSaving ? "Saving…" : "Save & Share"}</span>
                    </button>
                </footer>
            </div>
        </aside>
    );
}