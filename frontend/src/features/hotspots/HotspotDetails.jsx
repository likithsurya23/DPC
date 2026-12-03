"use client";

import { ChevronLeft, ChevronRight, Info, Video, X } from "lucide-react";

import { getButtonClassName } from "@/components/ui/Button";
import { HOTSPOTS } from "@/config/showroomConfig";
import { useShowroomStore } from "@/stores/useShowroomStore";

export default function HotspotDetails() {
    const selectedHotspot = useShowroomStore(
        (state) => state.selectedHotspot
    );
    const selectHotspot = useShowroomStore(
        (state) => state.selectHotspot
    );
    const closeHotspot = useShowroomStore(
        (state) => state.closeHotspot
    );

    const index = HOTSPOTS.findIndex(
        (item) => item.id === selectedHotspot
    );

    if (index === -1) return null;

    const hotspot = HOTSPOTS[index];
    const navigationButtonClass = getButtonClassName({
        size: "compact",
        iconOnly: true,
    });

    return (
        <aside
            aria-label="Product feature details"
            className="
                pointer-events-auto fixed right-3 top-16 z-40
                max-h-[calc(100dvh-5rem)] w-[calc(100%-1.5rem)]
                overflow-y-auto rounded-2xl border border-gray-200
                bg-white/95 shadow-xl backdrop-blur-xl
                sm:right-5 sm:top-24 sm:max-h-[calc(100dvh-7.5rem)] sm:w-[340px]
            "
        >
            <div className="flex items-center justify-between border-b border-gray-100 p-5">
                <div className="flex items-center gap-2">
                    <Info size={19} className="text-primary" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                        Feature {hotspot.number}
                    </span>
                </div>

                <button
                    type="button"
                    aria-label="Close feature details"
                    onClick={closeHotspot}
                    className={navigationButtonClass}
                >
                    <X size={18} aria-hidden="true" />
                </button>
            </div>

            <div className="space-y-4 p-5">
                <h2 className="text-xl font-semibold text-gray-900">
                    {hotspot.title}
                </h2>

                <p className="text-sm leading-relaxed text-gray-600">
                    {hotspot.description}
                </p>

                {hotspot.videoURL ? (
                    <video
                        key={hotspot.videoURL}
                        src={hotspot.videoURL}
                        controls
                        playsInline
                        preload="metadata"
                        className="aspect-video w-full rounded-xl bg-black"
                    />
                ) : (
                    <div className="flex flex-col items-center gap-3 rounded-xl bg-gray-100 px-4 py-8 text-center">
                        <Video
                            size={30}
                            strokeWidth={1.5}
                            className="text-gray-400"
                        />
                        <p className="text-xs text-gray-500">
                            Demonstration video not available
                        </p>
                    </div>
                )}
            </div>

            <div className="flex items-center justify-between border-t border-gray-100 p-4">
                <button
                    type="button"
                    aria-label="Previous feature"
                    disabled={index === 0}
                    onClick={() => selectHotspot(HOTSPOTS[index - 1].id)}
                    className={navigationButtonClass}
                >
                    <ChevronLeft size={18} />
                </button>

                <span className="text-xs text-gray-500">
                    {index + 1} of {HOTSPOTS.length}
                </span>

                <button
                    type="button"
                    aria-label="Next feature"
                    disabled={index === HOTSPOTS.length - 1}
                    onClick={() => selectHotspot(HOTSPOTS[index + 1].id)}
                    className={navigationButtonClass}
                >
                    <ChevronRight size={18} />
                </button>
            </div>
        </aside>
    );
}

export function ConfiguredHotspotCard({ hotspot, opensLeft, onClose }) {
    return (
        <div
            className={`
                pointer-events-none absolute top-1/2 z-10
                flex -translate-y-1/2 items-center
                ${opensLeft
                    ? "right-[calc(50%_+_7px)] flex-row-reverse"
                    : "left-[calc(50%_+_7px)]"
                }
            `}
        >
            <span
                aria-hidden="true"
                style={{ width: "var(--hotspot-line-width, 20px)" }}
                className="
                    h-px shrink-0 bg-[#d71920]
                    shadow-[0_1px_1px_rgba(0,0,0,0.18)]
                "
            />

            <div
                role="group"
                aria-label={hotspot.title}
                className="
                    pointer-events-auto relative flex shrink-0 items-center gap-2
                    overflow-hidden rounded-md border border-gray-200
                    bg-gradient-to-b from-white to-gray-50 px-3 py-1.5
                    shadow-[0_2px_0_#e5e7eb,0_5px_12px_rgba(15,23,42,0.18)]
                "
            >
                <span
                    aria-hidden="true"
                    className="
                        absolute right-0 top-0 h-2 w-2 bg-[#d71920]
                        [clip-path:polygon(0_0,100%_0,100%_100%)]
                    "
                />

                <span className="whitespace-nowrap text-xs font-semibold text-slate-900">
                    {hotspot.title}
                </span>

                <button
                    type="button"
                    aria-label={`Close ${hotspot.title} card`}
                    onClick={onClose}
                    className="
                        grid h-8 w-8 shrink-0 place-items-center rounded
                        text-slate-500 hover:bg-slate-100 hover:text-slate-900
                        focus-visible:outline-2 focus-visible:outline-[#d71920]
                    "
                >
                    <X size={13} aria-hidden="true" />
                </button>
            </div>
        </div>
    );
}