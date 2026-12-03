"use client";

import { useId, useState } from "react";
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

    return (
        <div
            className={`
                rounded-xl border transition-colors
                shadow-[inset_0_1px_0_white,0_3px_4px_#0f172a22]
                ${selected
                    ? "border-red-300 bg-gradient-to-br from-red-50 to-[#f9dfe2]"
                    : "border-slate-200 bg-gradient-to-br from-white to-slate-100"
                }
            `}
        >
            <div className="flex items-center gap-2 px-3">
                <label
                    className={`
                        flex min-h-11 min-w-0 flex-1 items-center gap-2
                        ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}
                    `}
                >
                    <input
                        type={radioName ? "radio" : "checkbox"}
                        name={radioName}
                        checked={selected}
                        disabled={disabled}
                        onChange={() => onToggle(accessory.id)}
                        className="h-4 w-4 shrink-0 accent-[#d71920] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d71920]"
                    />

                    <AccessoryThumbnail accessoryId={accessory.id} />

                    <span className="min-w-0 break-words text-sm font-semibold leading-tight text-slate-900">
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
                        flex h-10 w-10 shrink-0 items-center justify-center
                        rounded-full transition-colors hover:bg-white
                        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d71920]
                        ${showInfo ? "text-[#d71920]" : "text-slate-500"}
                    `}
                >
                    <Info size={16} aria-hidden="true" />
                </button>
            </div>

            <p
                id={descriptionId}
                hidden={!showInfo}
                className="border-t border-black/5 px-3 py-2 text-xs leading-relaxed text-slate-600"
            >
                {accessory.description || "Compatible optional accessory."}
            </p>
        </div>
    );
}