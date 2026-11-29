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

import { getButtonClassName } from "@/components/ui/Button";
import { ACCESSORIES } from "@/config/showroomConfig";
import { saveConfiguration } from "@/services/configurationService";
import { useConfigurationStore } from "@/stores/useConfigurationStore";
import {
    calculateConfigurationEstimate,
    formatPrice,
} from "@/utils/pricingUtils";
import AccessoryThumbnail, {
    BaseModelThumbnail,
} from "@/features/configurator/AccessoryThumbnail";

gsap.registerPlugin(useGSAP);

const raisedRow =
    "flex min-h-12 items-center gap-3 rounded-xl border border-white px-3 py-1.5 " +
    "shadow-[inset_0_1px_0_white,0_2px_0_#c9c9d1,0_4px_7px_#18203324]";

const button = getButtonClassName({
    size: "compact",
    className: "h-full w-full px-2 py-2",
});

const secondaryButton = button;

const primaryButton = button;

export default function ConfigurationSummary({
    product,
    onEdit,
    onViewInAR,
    isPreparingAR = false,
    arError = "",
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
    const editConfiguration = useConfigurationStore(
        (state) => state.editConfiguration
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

    const sourceAccessories =
        product.accessories?.length > 0 ? product.accessories : ACCESSORIES;

    const configuredAccessories = sourceAccessories.filter((accessory) =>
        accessoryIds.includes(accessory.id)
    );

    const {
        basePrice,
        accessorySubtotal,
        total,
        currency,
        usesSamplePricing,
    } = calculateConfigurationEstimate(product, configuredAccessories);

    const totalText = formatPrice(total, currency);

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
        (onEdit ?? editConfiguration)();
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
                    shadow-[inset_0_0_0_1px_white,0_2px_0_#d71920,0_5px_0_#a8abb3,0_16px_32px_-12px_#17233866]

                "
            >
                <header className="flex shrink-0 items-center gap-2 px-4 pb-3 pt-4 md:px-5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white bg-linear-to-b from-white to-[#f5dce0] text-[#bc111d] shadow-[0_2px_0_#d4b9bd]">
                        <Box size={19} aria-hidden="true" />
                    </span>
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
                            <ul className="divide-y divide-[#dce0e6] overflow-hidden rounded-xl border border-[#cdd2da] bg-[#f7f8fa] shadow-[inset_0_2px_4px_#18203315,0_1px_0_white]">
                                {configuredAccessories.map((accessory) => (
                                    <li
                                        key={accessory.id}
                                        className="flex min-h-12 items-center gap-3 px-3 py-1.5"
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
                        className="space-y-3 rounded-xl border border-[#d5d8df] bg-[#f9fafb] p-3 shadow-[inset_0_1px_3px_#15233612,0_1px_0_white]"
                    >
                        <dl className="space-y-2 text-sm">
                            <div className="flex justify-between gap-3">
                                <dt className="font-semibold text-slate-900">Base price</dt>
                                <dd className="font-semibold tabular-nums text-[#b8131a]">
                                    {formatPrice(basePrice, currency)}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-3">
                                <dt className="font-semibold text-slate-900">
                                    Accessories subtotal
                                </dt>
                                <dd className="font-semibold tabular-nums text-[#b8131a]">
                                    {formatPrice(accessorySubtotal, currency)}
                                </dd>
                            </div>
                        </dl>

                        <div className="border-t border-slate-200 pt-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-l-[3px] border-[#d71920] pl-3 py-1">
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
                            <div className="grid grid-cols-2 items-stretch gap-2">
                                <button type="button" onClick={handleCopy} className={secondaryButton}>
                                    {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                                    <span>{copied ? "Copied" : "Copy Link"}</span>
                                </button>
                                <a
                                    href={sharedURL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={secondaryButton}
                                >
                                    <ExternalLink size={14} aria-hidden="true" />
                                    <span>Open</span>
                                </a>
                            </div>
                        </section>
                    )}

                    {(arError || error) && (
                        <div
                            role="alert"
                            className="space-y-2 rounded-lg bg-red-50 p-3 text-xs text-red-700"
                        >
                            <p>{arError || error}</p>
                            {arError && (
                                <button
                                    type="button"
                                    onClick={onViewInAR}
                                    disabled={actionsDisabled}
                                    className={secondaryButton}
                                >
                                    <span>Retry View in AR</span>
                                </button>
                            )}
                        </div>
                    )}
                </div>

                <footer className="grid shrink-0 grid-cols-3 items-stretch gap-2 border-t border-[#d1d4dc] bg-linear-to-b from-[#f3f4f7] to-[#e4e6eb] px-4 pb-4 pt-3 md:px-5">
                    <button
                        type="button"
                        onClick={handleEdit}
                        disabled={actionsDisabled}
                        className={secondaryButton}
                    >
                        <SlidersHorizontal size={15} className="shrink-0" aria-hidden="true" />
                        <span>Edit</span>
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
