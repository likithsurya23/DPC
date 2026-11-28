"use client";

import Hotspot from "./Hotspot";
import { HOTSPOTS } from "@/config/showroomConfig";
import { useShowroomStore } from "@/stores/useShowroomStore";

const BASE_HOTSPOT = {
    id: "configured-base-tu11",
    title: "Base Model TU11",
    anchor: [0.46, 0.36, 1],
};

const ACCESSORY_HOTSPOTS = {
    "bp-tr12": {
        title: "BP TR12",
        anchor: [0.58, 0.5, 0.5],
    },
    "bp-tr12-variant": {
        title: "BP TR12 Variant",
        anchor: [0.58, 0.5, 0.5],
    },
    "finisher-fn15": {
        title: "Finisher FN15",
        anchor: [0.55, 0.62, 1],
    },
    "large-capacitor-lc10": {
        title: "Large Capacitor LC10",
        anchor: [0.5, 0.54, 1],
    },
    "tray-de12": {
        title: "Tray DE12",
        anchor: [0.5, 0.5, 1],
    },
};

function getMarkerPosition(bounds, anchor) {
    const offset = 0.025;

    return ["x", "y", "z"].map((axis, index) => {
        const fraction = anchor[index];
        const min = bounds.min[axis];
        const max = bounds.max[axis];
        const position = min + (max - min) * fraction;

        if (fraction === 0) return position - offset;
        if (fraction === 1) return position + offset;
        return position;
    });
}

export default function HotspotList({
    bounds,
    partBoundsById = {},
    selectedAccessoryIds = [],
    isConfiguring = false,
    isReviewing = false,
    assemblyModel,
}) {
    const mode = useShowroomStore((state) => state.mode);
    const showHotspots = useShowroomStore((state) => state.showHotspots);
    const isTransitioning = useShowroomStore(
        (state) => state.isTransitioning
    );

    if (mode !== "product" || isTransitioning || isReviewing) {
        return null;
    }

    if (!isConfiguring && !showHotspots) {
        return null;
    }

    const entries = isConfiguring
        ? [
            { hotspot: BASE_HOTSPOT, partBounds: bounds },
            ...selectedAccessoryIds
                .filter((id) => Object.hasOwn(ACCESSORY_HOTSPOTS, id))
                .map((id) => ({
                    hotspot: {
                        ...ACCESSORY_HOTSPOTS[id],
                        id: `configured-${id}`,
                    },
                    partBounds: partBoundsById[id],
                })),
        ]
        : HOTSPOTS.map((hotspot) => ({ hotspot, partBounds: bounds }));

    return (
        <group>
            {entries.map(({ hotspot, partBounds }) => {
                if (!partBounds || partBounds.isEmpty()) {
                    return null;
                }

                return (
                    <Hotspot
                        key={hotspot.id}
                        hotspot={hotspot}
                        position={getMarkerPosition(partBounds, hotspot.anchor)}
                        assemblyModel={assemblyModel}
                    />
                );
            })}
        </group>
    );
}