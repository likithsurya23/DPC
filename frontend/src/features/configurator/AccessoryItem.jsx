"use client";

import { useId, useState } from "react";
import { useGLTF } from "@react-three/drei";
import { Info } from "lucide-react";

import AccessoryThumbnail from "./AccessoryThumbnail";

export default function AccessoryItem({
    accessory,
    selected,
    onToggle,
    disabled = false,
    radioName,
}) {
    const descriptionId = useId();
    const [showInfo, setShowInfo] = useState(false);

    const preloadAccessoryModel = () => {
        if (!accessory?.modelURL) return;
        try {
            useGLTF.preload(accessory.modelURL);
        } catch {
            // Ignore preload errors
        }
    };

    return (
        <div
            onMouseEnter={preloadAccessoryModel}
            onFocus={preloadAccessoryModel}
            className={`
                rounded-xl border transition-colors
                shadow-[inset_0_1px_0_white,0_3px_4px_#0f172a22]
                ${selected
                    ? "border-red-300 bg-gradient-to-br from-red-50 to-[#f9dfe2]"
                    : "border-slate-200 bg-gradient-to-br from-white to-slate-100"
                }
            `}
        >
            <div className="flex items-center gap-1.5 px-2.5 md:gap-2 md:px-3">
                <label
                    className={`
                        flex min-h-9 min-w-0 flex-1 items-center gap-1.5 md:min-h-11 md:gap-2
                        ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}
                    `}
                >
                    <input
                        type={radioName ? "radio" : "checkbox"}
                        name={radioName}
                        checked={selected}
                        disabled={disabled}
                        onChange={() => onToggle(accessory.id)}
                        className="h-3.5 w-3.5 shrink-0 accent-[#d71920] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d71920] md:h-4 md:w-4"
                    />

                    <AccessoryThumbnail accessoryId={accessory.id} />

                    <span className="min-w-0 break-words text-xs font-semibold leading-tight text-slate-900 md:text-sm">
                        {accessory.name}
                    </span>
                </label>

                <button
                    type="button"
                    aria-label={`Details for ${accessory.name}`}
                    aria-expanded={showInfo}
                    aria-controls={descriptionId}
                    onClick={() => setShowInfo((value) => !value)}
                    className={`
                        flex h-8 w-8 shrink-0 items-center justify-center
                        rounded-full transition-colors hover:bg-white
                        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d71920]
                        md:h-10 md:w-10
                        ${showInfo ? "text-[#d71920]" : "text-slate-500"}
                    `}
                >
                    <Info size={14} className="md:h-4 md:w-4" aria-hidden="true" />
                </button>
            </div>

            <p
                id={descriptionId}
                hidden={!showInfo}
                className="border-t border-black/5 px-2.5 py-1.5 text-[11px] leading-snug text-slate-600 md:px-3 md:py-2 md:text-xs md:leading-relaxed"
            >
                {accessory.description || "Compatible optional accessory."}
            </p>
        </div>
    );
}