"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { QRCodeCanvas } from "qrcode.react";
import {
    ArrowLeft,
    ArrowUpRight,
    Box,
    Check,
    Download,
    FileText,
    LoaderCircle,
    Mail,
    Minus,
    Plus,
    X,
} from "lucide-react";

import { getButtonClassName } from "@/components/ui/Button";
import { createProposal } from "@/services/proposalService";
import {
    captureLiveShowroomPreview,
    generateProposalPdfBlob,
} from "@/utils/proposalPdf";
import { formatPrice } from "@/utils/pricingUtils";

gsap.registerPlugin(useGSAP);

const primaryRedBtnClass = getButtonClassName({
    size: "compact",
    className: "min-h-[38px] w-full px-3 py-1.5 text-xs",
});

const inputClass =
    "dpc-3d-recessed w-full rounded-xl px-3 py-2 text-xs text-slate-900 " +
    "placeholder:text-slate-400 transition-colors " +
    "focus:border-[#E60012] focus:outline-none focus:ring-2 focus:ring-[#E60012]/20 md:text-sm";

function formatDisplayDate(isoOrDate) {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    return d.toLocaleDateString("en-IN", {
        year: "numeric",
        month: "short",
        day: "2-digit",
    });
}

function getPreviewReference(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `SHP-${y}${m}${d}-DRAFT`;
}

function useDesktopTilt() {
    const handlePointerMove = useCallback((event) => {
        if (
            event.pointerType !== "mouse" ||
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
            return;
        }
        const el = event.currentTarget;
        const rect = el.getBoundingClientRect();
        const nx = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        const ny = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;

        gsap.to(el, {
            rotateX: -ny * 7,
            rotateY: nx * 7,
            transformPerspective: 700,
            duration: 0.22,
            ease: "power2.out",
            overwrite: "auto",
        });
    }, []);

    const handlePointerLeave = useCallback((event) => {
        const el = event.currentTarget;
        gsap.to(el, {
            rotateX: 0,
            rotateY: 0,
            duration: 0.28,
            ease: "power2.out",
            overwrite: "auto",
            clearProps: "transform",
        });
    }, []);

    return { handlePointerMove, handlePointerLeave };
}

export default function SaveShareProposalModal({
    open,
    onClose,
    product,
    accessories = [],
    accessoryIds = [],
    unitPrice = null,
    currency = "INR",
    usesSamplePricing = false,
}) {
    const backdropRef = useRef(null);
    const panelRef = useRef(null);
    const stepBodyRef = useRef(null);
    const qrCanvasRef = useRef(null);
    const previewCardRef = useRef(null);
    const fullPreviewCloseBtnRef = useRef(null);
    const isClosingRef = useRef(false);

    const [step, setStep] = useState(1);
    const [customerName, setCustomerName] = useState("");
    const [companyName, setCompanyName] = useState("");
    const [customerEmail, setCustomerEmail] = useState("");
    const [salesRepName, setSalesRepName] = useState("");
    const [quantityInput, setQuantityInput] = useState("1");
    const [remarks, setRemarks] = useState("");
    const [previewSnapshot, setPreviewSnapshot] = useState("");

    const [formError, setFormError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [savedProposal, setSavedProposal] = useState(null);
    const [shareFeedback, setShareFeedback] = useState("");
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const [pdfPreview, setPdfPreview] = useState({ blob: null, url: "" });
    const [isFullPreviewOpen, setIsFullPreviewOpen] = useState(false);

    const { handlePointerMove, handlePointerLeave } = useDesktopTilt();

    const draftRef = useMemo(() => getPreviewReference(), []);
    const draftDate = useMemo(() => formatDisplayDate(), []);

    const parsedQuantity = useMemo(() => {
        const n = Number.parseInt(quantityInput, 10);
        if (!Number.isFinite(n) || n < 1) return 1;
        return Math.min(999, n);
    }, [quantityInput]);

    const dynamicTotal =
        unitPrice !== null && Number.isFinite(Number(unitPrice))
            ? Number(unitPrice) * parsedQuantity
            : null;

    // Capture live configured 3D printer snapshot when modal mounts
    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        captureLiveShowroomPreview().then((dataUrl) => {
            if (!cancelled && dataUrl) {
                setPreviewSnapshot(dataUrl);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [open]);

    const handleClose = useCallback(() => {
        if (isClosingRef.current) return;

        const backdrop = backdropRef.current;
        const panel = panelRef.current;
        const reducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (reducedMotion || !backdrop || !panel) {
            onClose();
            return;
        }

        isClosingRef.current = true;
        gsap.killTweensOf([backdrop, panel]);

        const isMobile = window.innerWidth < 768;
        gsap.to(backdrop, {
            opacity: 0,
            duration: 0.2,
            ease: "power2.in",
        });
        gsap.to(panel, {
            opacity: isMobile ? 1 : 0,
            scale: isMobile ? 1 : 0.97,
            rotateX: isMobile ? 0 : 3,
            y: isMobile ? 56 : 12,
            duration: 0.22,
            ease: "power2.in",
            onComplete: () => {
                isClosingRef.current = false;
                onClose();
            },
        });
    }, [onClose]);

    // Escape key closes modal (or full PDF dialog first)
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event) => {
            if (event.key !== "Escape") return;
            if (isFullPreviewOpen) {
                event.stopPropagation();
                setIsFullPreviewOpen(false);
                requestAnimationFrame(() => previewCardRef.current?.focus());
                return;
            }
            handleClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [handleClose, isFullPreviewOpen, open]);

    // Focus close button when full PDF preview dialog opens
    useEffect(() => {
        if (isFullPreviewOpen) {
            requestAnimationFrame(() => fullPreviewCloseBtnRef.current?.focus());
        }
    }, [isFullPreviewOpen]);

    // Generate shared PDF Blob + Object URL whenever Step 2 proposal data updates
    useEffect(() => {
        if (!open || step !== 2 || !savedProposal || !product) {
            return;
        }

        let revoked = false;
        let generatedUrl = "";

        const rafId = window.requestAnimationFrame(() => {
            try {
                const qrCanvas = qrCanvasRef.current?.querySelector("canvas") || null;
                const blob = generateProposalPdfBlob({
                    proposal: savedProposal,
                    productName: product.name,
                    accessories,
                    previewDataUrl: previewSnapshot,
                    qrCanvas,
                    shareURL: savedProposal.shareURL,
                });
                generatedUrl = URL.createObjectURL(blob);
                if (!revoked) {
                    setPdfPreview({ blob, url: generatedUrl });
                } else {
                    URL.revokeObjectURL(generatedUrl);
                }
            } catch (err) {
                console.error("PDF preview generation failed:", err);
            }
        });

        return () => {
            revoked = true;
            window.cancelAnimationFrame(rafId);
            if (generatedUrl) {
                URL.revokeObjectURL(generatedUrl);
            }
        };
    }, [accessories, open, previewSnapshot, product, savedProposal, step]);

    // Dimensional modal entrance + staggered card elevation
    useGSAP(
        () => {
            if (!open) return;
            const backdrop = backdropRef.current;
            const panel = panelRef.current;
            if (!backdrop || !panel) return;

            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                gsap.set([backdrop, panel], { opacity: 1, y: 0, scale: 1, rotateX: 0 });
                return;
            }

            const isMobile = window.innerWidth < 768;
            gsap.killTweensOf([backdrop, panel]);

            gsap.fromTo(
                backdrop,
                { opacity: 0 },
                { opacity: 1, duration: 0.24, ease: "power2.out" }
            );

            gsap.fromTo(
                panel,
                {
                    opacity: isMobile ? 1 : 0,
                    scale: isMobile ? 1 : 0.95,
                    rotateX: isMobile ? 0 : 5,
                    y: isMobile ? 64 : 18,
                },
                {
                    opacity: 1,
                    scale: 1,
                    rotateX: 0,
                    y: 0,
                    duration: 0.32,
                    ease: "power3.out",
                    clearProps: "opacity,transform",
                }
            );
        },
        { dependencies: [open] }
    );

    // Staggered 3D card elevation on open & step switch
    useGSAP(
        () => {
            if (!open || !stepBodyRef.current) return;
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                return;
            }

            const cards = stepBodyRef.current.querySelectorAll("[data-proposal-card]");
            if (!cards.length) return;

            gsap.killTweensOf(cards);
            gsap.fromTo(
                cards,
                { opacity: 0, y: 10, scale: 0.985 },
                {
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    duration: 0.26,
                    stagger: 0.045,
                    ease: "power3.out",
                    clearProps: "opacity,transform",
                }
            );
        },
        { scope: stepBodyRef, dependencies: [open, step] }
    );

    if (!open || !product || typeof document === "undefined") return null;

    function adjustQuantity(delta) {
        const next = Math.min(999, Math.max(1, parsedQuantity + delta));
        setQuantityInput(String(next));
    }

    async function handleGenerateProposal(event) {
        event.preventDefault();
        if (isSubmitting) return;

        const cleanCustomer = customerName.trim();
        const cleanCompany = companyName.trim();
        const cleanRep = salesRepName.trim();
        const cleanEmail = customerEmail.trim();
        const qty = Number(quantityInput);

        if (!cleanCustomer) {
            setFormError("Please enter the customer name.");
            return;
        }
        if (!cleanCompany) {
            setFormError("Please enter the company or organization name.");
            return;
        }
        if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            setFormError("Please enter a valid customer email address.");
            return;
        }
        if (!cleanRep) {
            setFormError("Please enter the sales representative name.");
            return;
        }
        if (!Number.isInteger(qty) || qty < 1 || qty > 999) {
            setFormError(
                "Required printer quantity must be a whole number between 1 and 999."
            );
            return;
        }

        setIsSubmitting(true);
        setFormError("");
        setShareFeedback("");

        try {
            const created = await createProposal({
                productId: product.id,
                accessoryIds,
                customerName: cleanCustomer,
                companyName: cleanCompany,
                customerEmail: cleanEmail,
                salesRepName: cleanRep,
                quantity: qty,
                remarks: remarks.trim(),
            });

            setSavedProposal(created);
            setStep(2);
        } catch (err) {
            console.error("Proposal creation failed:", err);
            setFormError(
                err?.message || "Unable to save sales proposal. Please try again."
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    async function handleDownloadPdf() {
        if (!savedProposal || isGeneratingPdf) return;
        setIsGeneratingPdf(true);
        setShareFeedback("");

        try {
            let blob = pdfPreview.blob;
            if (!blob) {
                const previewDataUrl =
                    previewSnapshot || (await captureLiveShowroomPreview());
                const qrCanvas = qrCanvasRef.current?.querySelector("canvas") || null;

                blob = generateProposalPdfBlob({
                    proposal: savedProposal,
                    productName: product.name,
                    accessories,
                    previewDataUrl,
                    qrCanvas,
                    shareURL: savedProposal.shareURL,
                });
            }

            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = `SHARP-Proposal-${savedProposal.proposalId}.pdf`;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        } catch (err) {
            console.error("PDF generation failed:", err);
            setShareFeedback("Unable to generate PDF proposal. Please try again.");
        } finally {
            setIsGeneratingPdf(false);
        }
    }

    function handleEmailShare() {
        if (!savedProposal) return;
        const subject = encodeURIComponent(
            `SHARP Proposal ${savedProposal.proposalId} — ${product.name}`
        );
        const accessoryLines =
            accessories.length > 0
                ? accessories.map((a) => `- ${a.name}`).join("\n")
                : "- None";
        const body = encodeURIComponent(
            [
                `Hello ${savedProposal.customerName},`,
                "",
                `Please find your configured SHARP Digital Product Catalogue proposal (${savedProposal.proposalId}):`,
                `Printer: ${product.name}`,
                `Quantity: ${savedProposal.quantity}`,
                `Estimated Total: ${formatPrice(savedProposal.estimatedTotal, savedProposal.currency)}`,
                "",
                "Selected Accessories:",
                accessoryLines,
                "",
                `Interactive 3D Configuration: ${savedProposal.shareURL}`,
                "",
                `Prepared by: ${savedProposal.salesRepName}`,
            ].join("\n")
        );

        const to = encodeURIComponent(savedProposal.customerEmail || "");
        window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
    }

    const activeRefId = savedProposal?.proposalId || draftRef;
    const activeDate = savedProposal?.preparedAt
        ? formatDisplayDate(savedProposal.preparedAt)
        : draftDate;

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="proposal-modal-title"
            className="dpc-proposal-stage fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-4"
        >
            {/* Backdrop */}
            <div
                ref={backdropRef}
                aria-hidden="true"
                onClick={handleClose}
                className="fixed inset-0 bg-slate-950/45 backdrop-blur-[3px]"
            />

            {/* Dimensional 3D Shell */}
            <div
                ref={panelRef}
                className="
                    dpc-proposal-shell
                    relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden
                    rounded-t-[24px] md:max-h-[88dvh] md:max-w-[560px] md:rounded-[24px]
                "
            >
                {/* Header */}
                <header className="shrink-0 border-b border-[#d9dde6] px-4 pb-3 pt-2 md:px-5 md:pt-4">
                    <span
                        aria-hidden="true"
                        className="mx-auto mb-2 block h-1 w-9 rounded-full bg-slate-300/90 md:hidden"
                    />
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                            <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white bg-linear-to-b from-white to-[#f6dde1] text-[#E60012] shadow-[0_2px_0_#d5b8bd,0_4px_10px_-4px_rgba(230,0,18,0.28)]">
                                <FileText size={17} aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                                <h2
                                    id="proposal-modal-title"
                                    className="truncate text-base font-extrabold tracking-tight text-slate-900 md:text-lg"
                                >
                                    {step === 1
                                        ? "Customer Sales Proposal"
                                        : "Proposal Ready to Share"}
                                </h2>
                                <p className="truncate text-[11px] font-semibold text-slate-500">
                                    Ref: {activeRefId} · {activeDate}
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleClose}
                            aria-label="Close Save and Share panel"
                            className="
                                dpc-3d-btn-secondary !min-h-0 !h-8 !w-8 !rounded-full !p-0
                                text-slate-700
                            "
                        >
                            <X size={15} strokeWidth={2.2} aria-hidden="true" />
                        </button>
                    </div>
                </header>

                {/* Scrollable Body */}
                <div
                    ref={stepBodyRef}
                    className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5 md:px-5 md:py-4"
                >
                    {step === 1 ? (
                        <form
                            id="proposal-details-form"
                            onSubmit={handleGenerateProposal}
                            className="space-y-3.5"
                            noValidate
                        >
                            {/* Elevated 3D Product Summary Card */}
                            <section
                                data-proposal-card
                                aria-label="Configured product summary"
                                className="dpc-3d-card rounded-2xl p-3"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="dpc-3d-recessed flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl p-1">
                                        {previewSnapshot ? (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img
                                                src={previewSnapshot}
                                                alt={`${product.name} configured preview`}
                                                className="h-full w-full rounded-lg object-cover"
                                            />
                                        ) : (
                                            <Box
                                                size={22}
                                                className="text-[#E60012]"
                                                aria-hidden="true"
                                            />
                                        )}
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-bold text-slate-900">
                                            {product.name}
                                        </p>
                                        <p className="text-[11px] font-medium text-slate-600">
                                            {accessories.length} accessor
                                            {accessories.length === 1 ? "y" : "ies"} selected
                                        </p>
                                        <p className="mt-0.5 text-xs font-semibold tabular-nums text-slate-700">
                                            Unit: {formatPrice(unitPrice, currency)}
                                        </p>
                                    </div>
                                </div>

                                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5">
                                    <div className="border-l-[3px] border-[#E60012] pl-2.5">
                                        <p className="text-xs font-bold text-slate-900">
                                            Estimated Total ({parsedQuantity}×)
                                        </p>
                                        {usesSamplePricing && dynamicTotal !== null && (
                                            <p className="text-[10.5px] text-slate-500">
                                                Sample pricing
                                            </p>
                                        )}
                                    </div>
                                    <span className="text-lg font-extrabold tabular-nums text-[#E60012]">
                                        {formatPrice(dynamicTotal, currency)}
                                    </span>
                                </div>
                            </section>

                            {/* Customer Information Surface */}
                            <section
                                data-proposal-card
                                aria-label="Customer information"
                                className="dpc-3d-card space-y-2.5 rounded-2xl p-3"
                            >
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    Customer Information
                                </p>
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                    <label className="block space-y-1">
                                        <span className="text-xs font-semibold text-slate-800">
                                            Customer Name <span className="text-[#E60012]">*</span>
                                        </span>
                                        <input
                                            type="text"
                                            required
                                            maxLength={120}
                                            value={customerName}
                                            onChange={(e) => setCustomerName(e.target.value)}
                                            placeholder="e.g. Rajesh Kumar"
                                            className={inputClass}
                                        />
                                    </label>

                                    <label className="block space-y-1">
                                        <span className="text-xs font-semibold text-slate-800">
                                            Company / Organization{" "}
                                            <span className="text-[#E60012]">*</span>
                                        </span>
                                        <input
                                            type="text"
                                            required
                                            maxLength={140}
                                            value={companyName}
                                            onChange={(e) => setCompanyName(e.target.value)}
                                            placeholder="e.g. Apex Systems Pvt Ltd"
                                            className={inputClass}
                                        />
                                    </label>
                                </div>

                                <label className="block space-y-1">
                                    <span className="text-xs font-semibold text-slate-800">
                                        Customer Email{" "}
                                        <span className="text-slate-400">(optional)</span>
                                    </span>
                                    <input
                                        type="email"
                                        maxLength={160}
                                        value={customerEmail}
                                        onChange={(e) => setCustomerEmail(e.target.value)}
                                        placeholder="name@company.com"
                                        className={inputClass}
                                    />
                                </label>
                            </section>

                            {/* Sales & Order Details Surface */}
                            <section
                                data-proposal-card
                                aria-label="Sales and quantity details"
                                className="dpc-3d-card space-y-2.5 rounded-2xl p-3"
                            >
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    Sales Details
                                </p>
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_144px]">
                                    <label className="block space-y-1">
                                        <span className="text-xs font-semibold text-slate-800">
                                            Sales Representative{" "}
                                            <span className="text-[#E60012]">*</span>
                                        </span>
                                        <input
                                            type="text"
                                            required
                                            maxLength={120}
                                            value={salesRepName}
                                            onChange={(e) => setSalesRepName(e.target.value)}
                                            placeholder="e.g. Ananya Sharma"
                                            className={inputClass}
                                        />
                                    </label>

                                    <div className="space-y-1">
                                        <span className="block text-xs font-semibold text-slate-800">
                                            Quantity <span className="text-[#E60012]">*</span>
                                        </span>
                                        <div className="dpc-3d-recessed flex items-center justify-between rounded-xl p-1">
                                            <button
                                                type="button"
                                                aria-label="Decrease quantity"
                                                onClick={() => adjustQuantity(-1)}
                                                disabled={parsedQuantity <= 1}
                                                className="dpc-3d-btn-secondary !min-h-0 !h-7 !w-7 !rounded-lg !p-0"
                                            >
                                                <Minus size={13} aria-hidden="true" />
                                            </button>
                                            <input
                                                type="number"
                                                min={1}
                                                max={999}
                                                step={1}
                                                required
                                                aria-label="Required printer quantity"
                                                value={quantityInput}
                                                onChange={(e) =>
                                                    setQuantityInput(e.target.value)
                                                }
                                                className="w-12 bg-transparent text-center text-xs font-bold tabular-nums text-slate-900 focus:outline-none md:text-sm"
                                            />
                                            <button
                                                type="button"
                                                aria-label="Increase quantity"
                                                onClick={() => adjustQuantity(1)}
                                                disabled={parsedQuantity >= 999}
                                                className="dpc-3d-btn-secondary !min-h-0 !h-7 !w-7 !rounded-lg !p-0"
                                            >
                                                <Plus size={13} aria-hidden="true" />
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <label className="block space-y-1">
                                    <span className="text-xs font-semibold text-slate-800">
                                        Requirements / Remarks{" "}
                                        <span className="text-slate-400">(optional)</span>
                                    </span>
                                    <textarea
                                        rows={2}
                                        maxLength={1000}
                                        value={remarks}
                                        onChange={(e) => setRemarks(e.target.value)}
                                        placeholder="Delivery timeline, installation notes, or custom requirements…"
                                        className={`${inputClass} resize-none`}
                                    />
                                </label>
                            </section>

                            {formError && (
                                <p
                                    role="alert"
                                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                                >
                                    {formError}
                                </p>
                            )}
                        </form>
                    ) : savedProposal ? (
                        <div className="space-y-3.5">
                            {/* Elevated Customer & Pricing Summary Card */}
                            <section
                                data-proposal-card
                                className="dpc-3d-card rounded-2xl p-3.5"
                            >
                                <div className="flex flex-col gap-2.5 md:flex-row md:items-start md:justify-between md:gap-3">
                                    <div className="min-w-0">
                                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#E60012]">
                                            Prepared For
                                        </p>
                                        <p className="mt-0.5 text-sm font-extrabold text-slate-900">
                                            {savedProposal.customerName}
                                        </p>
                                        <p className="text-xs font-medium text-slate-600">
                                            {savedProposal.companyName}
                                            {savedProposal.customerEmail ? (
                                                <span className="hidden md:inline">
                                                    {" "}· {savedProposal.customerEmail}
                                                </span>
                                            ) : null}
                                        </p>
                                        <p className="mt-1 text-[11px] text-slate-500">
                                            Sales Rep: {savedProposal.salesRepName}
                                        </p>
                                    </div>

                                    <div className="flex w-full items-center justify-between gap-2 border-t border-slate-200/90 pt-2.5 md:w-auto md:block md:border-t-0 md:border-l-[3px] md:border-[#E60012] md:pl-3 md:pt-0 md:text-right">
                                        <p className="text-xs font-bold text-slate-900 md:hidden">
                                            Estimated total
                                        </p>
                                        <div className="text-right">
                                            <p className="text-[11px] font-medium text-slate-500">
                                                {savedProposal.quantity} ×{" "}
                                                {formatPrice(
                                                    savedProposal.unitPrice,
                                                    savedProposal.currency
                                                )}
                                            </p>
                                            <p className="text-xl font-extrabold tabular-nums text-[#E60012]">
                                                {formatPrice(
                                                    savedProposal.estimatedTotal,
                                                    savedProposal.currency
                                                )}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            {/* Clickable Proposal Preview Card (matching mockup) */}
                            <button
                                ref={previewCardRef}
                                type="button"
                                data-proposal-card
                                onClick={() => setIsFullPreviewOpen(true)}
                                onPointerMove={handlePointerMove}
                                onPointerLeave={handlePointerLeave}
                                className="
                                    dpc-3d-tile group flex w-full items-center gap-4 rounded-2xl
                                    px-4 py-4 text-left
                                    focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E60012]
                                    sm:gap-6 sm:px-6 sm:py-5
                                "
                            >
                                {/* Left: Tilted A4 Miniature Paper Preview */}
                                <div className="relative aspect-[1/1.414] w-[88px] shrink-0 -rotate-2 overflow-hidden rounded-[4px] border border-slate-200/90 bg-white shadow-[0_10px_22px_-6px_rgba(15,23,42,0.22),0_2px_6px_rgba(15,23,42,0.08)] transition-transform duration-300 group-hover:rotate-0 sm:w-[104px]">
                                    <div className="flex h-full w-full flex-col justify-between p-1.5 text-[4.5px] leading-tight text-slate-800 sm:p-2 sm:text-[5px]">
                                        {/* Top red bar + SHARP header */}
                                        <div>
                                            <div className="-mx-1.5 -mt-1.5 mb-1 h-[2.5px] bg-[#d71920] sm:-mx-2 sm:-mt-2" />
                                            <div className="flex items-start justify-between gap-1 border-b border-slate-100 pb-1">
                                                <div>
                                                    <p className="text-[7px] font-black tracking-tight text-[#d71920] sm:text-[8px]">
                                                        SHARP
                                                    </p>
                                                    <p className="text-[3.5px] font-semibold text-slate-400">
                                                        DIGITAL PRODUCT CATALOGUE
                                                    </p>
                                                </div>
                                                <div className="text-right text-[3.5px] text-slate-500">
                                                    <p className="font-bold text-slate-700">
                                                        {savedProposal.proposalId}
                                                    </p>
                                                    <p>{activeDate}</p>
                                                </div>
                                            </div>

                                            {/* Customer + Sales mini boxes */}
                                            <div className="mt-1 grid grid-cols-2 gap-1">
                                                <div className="rounded-[2px] border border-slate-200/80 bg-slate-50/70 p-1">
                                                    <p className="text-[3.2px] font-bold text-[#d71920]">
                                                        PREPARED FOR
                                                    </p>
                                                    <p className="truncate font-bold text-slate-900">
                                                        {savedProposal.customerName}
                                                    </p>
                                                    <p className="truncate text-slate-500">
                                                        {savedProposal.companyName}
                                                    </p>
                                                </div>
                                                <div className="rounded-[2px] border border-slate-200/80 bg-slate-50/70 p-1">
                                                    <p className="text-[3.2px] font-bold text-[#d71920]">
                                                        SALES REP
                                                    </p>
                                                    <p className="truncate font-bold text-slate-900">
                                                        {savedProposal.salesRepName}
                                                    </p>
                                                    <p className="text-slate-500">
                                                        Qty: {savedProposal.quantity}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Configured printer snapshot + price */}
                                            <div className="mt-1 flex items-center gap-1 rounded-[2px] border border-slate-200/80 bg-slate-50/80 p-1">
                                                <div className="flex h-6 w-7 shrink-0 items-center justify-center overflow-hidden rounded-[2px] bg-white">
                                                    {previewSnapshot ? (
                                                        /* eslint-disable-next-line @next/next/no-img-element */
                                                        <img
                                                            src={previewSnapshot}
                                                            alt=""
                                                            className="h-full w-full object-contain"
                                                        />
                                                    ) : (
                                                        <Box size={8} className="text-[#d71920]" />
                                                    )}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate font-bold text-slate-900">
                                                        {product.name}
                                                    </p>
                                                    <p className="font-extrabold text-[#b8131a]">
                                                        {formatPrice(
                                                            savedProposal.estimatedTotal,
                                                            savedProposal.currency
                                                        )}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Mini itemized lines */}
                                            <div className="mt-1 space-y-[2px]">
                                                <div className="h-[2.5px] w-full rounded-full bg-slate-200/90" />
                                                <div className="h-[2px] w-4/5 rounded-full bg-slate-100" />
                                                <div className="h-[2px] w-3/4 rounded-full bg-slate-100" />
                                            </div>
                                        </div>

                                        {/* Bottom link + QR miniature */}
                                        <div className="flex items-end justify-between gap-1 border-t border-slate-100 pt-1">
                                            <div className="min-w-0 flex-1 space-y-[2px]">
                                                <p className="text-[3.2px] font-bold text-[#d71920]">
                                                    INTERACTIVE 3D LINK
                                                </p>
                                                <div className="h-[2px] w-full rounded-full bg-blue-200/80" />
                                                <div className="h-[1.5px] w-4/5 rounded-full bg-slate-200" />
                                            </div>
                                            <div className="shrink-0 rounded-[1px] border border-slate-200 bg-white p-[1px]">
                                                <QRCodeCanvas
                                                    value={savedProposal.shareURL}
                                                    size={14}
                                                    level="L"
                                                    bgColor="#ffffff"
                                                    fgColor="#111827"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Right: Proposal Preview Details */}
                                <div className="min-w-0 flex-1">
                                    <p className="text-lg font-extrabold tracking-tight text-[#111827] sm:text-[22px]">
                                        Proposal Preview
                                    </p>
                                    <p className="mt-1 truncate text-xs font-medium text-slate-500 sm:text-sm">
                                        {product.name} · {accessories.length} accessor
                                        {accessories.length === 1 ? "y" : "ies"}
                                    </p>
                                    <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#c9101b] sm:text-sm">
                                        <span>View full proposal</span>
                                        <ArrowUpRight
                                            size={15}
                                            strokeWidth={2.4}
                                            className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                                            aria-hidden="true"
                                        />
                                    </span>
                                </div>
                            </button>

                            {/* Download PDF & Share via Email Tiles */}
                            <div
                                data-proposal-card
                                className="grid grid-cols-2 gap-2 sm:gap-2.5"
                            >
                                <button
                                    type="button"
                                    onClick={handleDownloadPdf}
                                    onPointerMove={handlePointerMove}
                                    onPointerLeave={handlePointerLeave}
                                    disabled={isGeneratingPdf}
                                    className="
                                        dpc-3d-tile flex flex-col items-start gap-2 rounded-2xl p-3 text-left
                                        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E60012]
                                        sm:p-3.5
                                    "
                                >
                                    <span className="grid size-8 place-items-center rounded-xl border border-white bg-linear-to-b from-white to-[#f6dde1] text-[#E60012] shadow-[0_2px_0_#d5b8bd]">
                                        {isGeneratingPdf ? (
                                            <LoaderCircle
                                                size={15}
                                                className="animate-spin"
                                                aria-hidden="true"
                                            />
                                        ) : (
                                            <Download size={15} aria-hidden="true" />
                                        )}
                                    </span>
                                    <div>
                                        <p className="text-xs font-bold text-slate-900">
                                            {isGeneratingPdf
                                                ? "Generating…"
                                                : "Download PDF"}
                                        </p>
                                        <p className="text-[10.5px] text-slate-500">
                                            Branded sales proposal
                                        </p>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={handleEmailShare}
                                    onPointerMove={handlePointerMove}
                                    onPointerLeave={handlePointerLeave}
                                    className="
                                        dpc-3d-tile flex flex-col items-start gap-2 rounded-2xl p-3.5 text-left
                                        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E60012]
                                    "
                                >
                                    <span className="grid size-8 place-items-center rounded-xl border border-white bg-linear-to-b from-white to-[#f6dde1] text-[#E60012] shadow-[0_2px_0_#d5b8bd]">
                                        <Mail size={15} aria-hidden="true" />
                                    </span>
                                    <div>
                                        <p className="text-xs font-bold text-slate-900">
                                            Share via Email
                                        </p>
                                        <p className="text-[10.5px] text-slate-500">
                                            Prefilled client email
                                        </p>
                                    </div>
                                </button>
                            </div>

                            {/* Hidden QR Code Canvas for PDF embedding */}
                            <div ref={qrCanvasRef} className="sr-only" aria-hidden="true">
                                <QRCodeCanvas
                                    value={savedProposal.shareURL}
                                    size={150}
                                    level="M"
                                    bgColor="#ffffff"
                                    fgColor="#111827"
                                />
                            </div>

                            {shareFeedback && (
                                <p
                                    role="status"
                                    className="dpc-3d-card rounded-xl px-3 py-2 text-xs font-medium text-slate-700"
                                >
                                    {shareFeedback}
                                </p>
                            )}
                        </div>
                    ) : null}
                </div>

                {/* Sticky Footer */}
                <footer className="shrink-0 border-t border-[#d4d8e2] bg-linear-to-b from-[#f4f5f8] to-[#e4e6ed] px-4 py-3 md:px-5">
                    {step === 1 ? (
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={handleClose}
                                disabled={isSubmitting}
                                className="dpc-3d-btn-secondary w-full"
                            >
                                <span>Cancel</span>
                            </button>
                            <button
                                type="submit"
                                form="proposal-details-form"
                                disabled={isSubmitting}
                                className={primaryRedBtnClass}
                            >
                                {isSubmitting ? (
                                    <LoaderCircle
                                        size={14}
                                        className="animate-spin"
                                        aria-hidden="true"
                                    />
                                ) : (
                                    <FileText size={14} aria-hidden="true" />
                                )}
                                <span>
                                    {isSubmitting ? "Saving…" : "Create Proposal"}
                                </span>
                            </button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => setStep(1)}
                                className="dpc-3d-btn-secondary w-full"
                            >
                                <ArrowLeft size={14} aria-hidden="true" />
                                <span>Edit Details</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleClose}
                                className={primaryRedBtnClass}
                            >
                                <Check size={14} aria-hidden="true" />
                                <span>Done</span>
                            </button>
                        </div>
                    )}
                </footer>
            </div>

            {/* Full PDF Preview Dialog */}
            {isFullPreviewOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Full PDF Proposal Preview"
                    className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6"
                >
                    <div
                        aria-hidden="true"
                        onClick={() => {
                            setIsFullPreviewOpen(false);
                            requestAnimationFrame(() =>
                                previewCardRef.current?.focus()
                            );
                        }}
                        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[3px]"
                    />
                    <div className="dpc-proposal-shell relative z-10 flex h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl">
                        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#d9dde6] px-4 py-3">
                            <div className="min-w-0">
                                <h3 className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
                                    Proposal Preview — {savedProposal?.proposalId}
                                </h3>
                                <p className="truncate text-[11px] text-slate-500">
                                    {product.name} · {savedProposal?.quantity} unit
                                    {savedProposal?.quantity === 1 ? "" : "s"}
                                </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleDownloadPdf}
                                    disabled={isGeneratingPdf}
                                    className="dpc-3d-btn-secondary !min-h-0 !px-3 !py-1.5 text-xs"
                                >
                                    <Download
                                        size={14}
                                        className="text-[#E60012]"
                                        aria-hidden="true"
                                    />
                                    <span>Download PDF</span>
                                </button>
                                <button
                                    ref={fullPreviewCloseBtnRef}
                                    type="button"
                                    aria-label="Close full proposal preview"
                                    onClick={() => {
                                        setIsFullPreviewOpen(false);
                                        requestAnimationFrame(() =>
                                            previewCardRef.current?.focus()
                                        );
                                    }}
                                    className="dpc-3d-btn-secondary !min-h-0 !h-8 !w-8 !rounded-full !p-0 text-slate-700"
                                >
                                    <X size={15} strokeWidth={2.2} aria-hidden="true" />
                                </button>
                            </div>
                        </header>
                        <div className="min-h-0 flex-1 overflow-auto bg-[#e8eaef] p-2 sm:p-4">
                            {pdfPreview.url ? (
                                <iframe
                                    src={`${pdfPreview.url}#view=FitH`}
                                    title="Complete sales proposal PDF"
                                    className="h-full min-h-[520px] w-full rounded-xl border border-slate-300 bg-white shadow-sm"
                                />
                            ) : (
                                <div className="flex h-full items-center justify-center text-xs font-medium text-slate-600">
                                    Preparing PDF preview…
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>,
        document.body
    );
}
