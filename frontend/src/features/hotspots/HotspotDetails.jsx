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
                pointer-events-auto fixed right-3 top-14 z-40
                max-h-[calc(100dvh-5rem)] w-[calc(100%-2rem)] max-w-[290px]
                overflow-y-auto rounded-xl border border-gray-200
                bg-white/95 shadow-xl backdrop-blur-xl
                md:right-5 md:top-24 md:max-h-[calc(100dvh-7.5rem)] md:w-[340px] md:max-w-none md:rounded-2xl
            "
        >
            <div className="flex items-center justify-between border-b border-gray-100 p-3 md:p-5">
                <div className="flex items-center gap-1.5 md:gap-2">
                    <Info size={15} className="text-primary md:h-[19px] md:w-[19px]" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-primary md:text-xs">
                        Feature {hotspot.number}
                    </span>
                </div>

                <button
                    type="button"
                    aria-label="Close feature details"
                    onClick={closeHotspot}
                    className={navigationButtonClass}
                >
                    <X size={14} className="md:h-[18px] md:w-[18px]" aria-hidden="true" />
                </button>
            </div>

            <div className="space-y-2.5 p-3 md:space-y-4 md:p-5">
                <h2 className="text-base font-semibold text-gray-900 md:text-xl">
                    {hotspot.title}
                </h2>

                <p className="text-xs leading-snug text-gray-600 md:text-sm md:leading-relaxed">
                    {hotspot.description}
                </p>

                {hotspot.videoURL ? (
                    <video
                        key={hotspot.videoURL}
                        src={hotspot.videoURL}
                        controls
                        playsInline
                        preload="metadata"
                        className="aspect-video w-full rounded-lg bg-black md:rounded-xl"
                    />
                ) : (
                    <div className="flex flex-col items-center gap-2 rounded-lg bg-gray-100 px-3 py-5 text-center md:gap-3 md:rounded-xl md:px-4 md:py-8">
                        <Video
                            size={22}
                            strokeWidth={1.5}
                            className="text-gray-400 md:h-[30px] md:w-[30px]"
                        />
                        <p className="text-[11px] text-gray-500 md:text-xs">
                            Demonstration video not available
                        </p>
                    </div>
                )}
            </div>

            <div className="flex items-center justify-between border-t border-gray-100 p-2.5 md:p-4">
                <button
                    type="button"
                    aria-label="Previous feature"
                    disabled={index === 0}
                    onClick={() => selectHotspot(HOTSPOTS[index - 1].id)}
                    className={navigationButtonClass}
                >
                    <ChevronLeft size={14} className="md:h-[18px] md:w-[18px]" />
                </button>

                <span className="text-[11px] text-gray-500 md:text-xs">
                    {index + 1} of {HOTSPOTS.length}
                </span>

                <button
                    type="button"
                    aria-label="Next feature"
                    disabled={index === HOTSPOTS.length - 1}
                    onClick={() => selectHotspot(HOTSPOTS[index + 1].id)}
                    className={navigationButtonClass}
                >
                    <ChevronRight size={14} className="md:h-[18px] md:w-[18px]" />
                </button>
            </div>
        </aside>
    );
}

export function ConfiguredHotspotCard({ hotspot, onClose }) {
    return (
        <div
            style={{
                transform: "translateY(calc(-50% + var(--hotspot-card-y, 0px)))",
            }}
            className="
                pointer-events-none absolute top-1/2 z-10
                flex items-center
                group-data-[opens-left=true]/host:right-[calc(50%_+_5px)]
                group-data-[opens-left=true]/host:left-auto
                group-data-[opens-left=true]/host:flex-row-reverse
                group-data-[opens-left=false]/host:left-[calc(50%_+_5px)]
                group-data-[opens-left=false]/host:right-auto
                group-data-[opens-left=false]/host:flex-row
                md:group-data-[opens-left=true]/host:right-[calc(50%_+_7px)]
                md:group-data-[opens-left=false]/host:left-[calc(50%_+_7px)]
            "
        >
            <span
                aria-hidden="true"
                style={{ width: "var(--hotspot-line-width, 12px)" }}
                className="
                    h-[0.75px] shrink-0 bg-[#d71920]/85
                    shadow-[0_1px_1px_rgba(0,0,0,0.14)]
                    md:h-px md:bg-[#d71920] md:shadow-[0_1px_1px_rgba(0,0,0,0.18)]
                "
            />

            <div
                role="group"
                aria-label={hotspot.title}
                className="
                    pointer-events-auto relative flex max-w-[138px] shrink-0 items-center gap-1.5
                    overflow-hidden rounded border border-gray-200
                    bg-gradient-to-b from-white to-gray-50 px-2 py-1
                    shadow-[0_1px_0_#e5e7eb,0_3px_8px_rgba(15,23,42,0.16)]
                    md:max-w-none md:gap-2 md:rounded-md md:px-3 md:py-1.5
                    md:shadow-[0_2px_0_#e5e7eb,0_5px_12px_rgba(15,23,42,0.18)]
                "
            >
                <span
                    aria-hidden="true"
                    className="
                        absolute right-0 top-0 h-1.5 w-1.5 bg-[#d71920]
                        [clip-path:polygon(0_0,100%_0,100%_100%)]
                        md:h-2 md:w-2
                    "
                />

                <span className="line-clamp-2 text-[10.5px] font-semibold leading-tight text-slate-900 md:line-clamp-none md:whitespace-nowrap md:text-xs">
                    {hotspot.title}
                </span>

                <button
                    type="button"
                    aria-label={`Close ${hotspot.title} card`}
                    onClick={onClose}
                    className="
                        grid h-5 w-5 shrink-0 place-items-center rounded
                        text-slate-500 hover:bg-slate-100 hover:text-slate-900
                        focus-visible:outline-2 focus-visible:outline-[#d71920]
                        md:h-8 md:w-8
                    "
                >
                    <X size={11} className="md:h-[13px] md:w-[13px]" aria-hidden="true" />
                </button>
            </div>
        </div>
    );
}