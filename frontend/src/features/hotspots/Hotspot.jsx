"use client";

import { useMemo, useRef } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Box3, Vector3 } from "three";

import { ConfiguredHotspotCard } from "./HotspotDetails";
import { useShowroomStore } from "@/stores/useShowroomStore";

const MARKER_RADIUS = 7;
const CARD_GAP = 12;

const BOX_CORNERS = [
    [0, 0, 0],
    [0, 0, 1],
    [0, 1, 0],
    [0, 1, 1],
    [1, 0, 0],
    [1, 0, 1],
    [1, 1, 0],
    [1, 1, 1],
];

const LEFT_CARD_IDS = new Set([
    "configured-base-tu11",
    "configured-finisher-fn15",
    "configured-tray-de12",
]);

export default function Hotspot({ hotspot, position, assemblyModel }) {
    const anchorRef = useRef(null);
    const markerRef = useRef(null);
    const cardHostRef = useRef(null);

    const selectedHotspot = useShowroomStore((state) => state.selectedHotspot);
    const selectHotspot = useShowroomStore((state) => state.selectHotspot);
    const closeHotspot = useShowroomStore((state) => state.closeHotspot);

    const isSelected = selectedHotspot === hotspot.id;
    const isConfiguredMarker = hotspot.id.startsWith("configured-");
    const isCardOpen = isConfiguredMarker && isSelected;
    const opensLeft = LEFT_CARD_IDS.has(hotspot.id);

    const projection = useMemo(
        () => ({
            bounds: new Box3(),
            point: new Vector3(),
            cameraPosition: new Vector3(),
        }),
        []
    );

    useFrame(({ camera, size }) => {
        const anchor = anchorRef.current;
        const cardHost = cardHostRef.current;
        const assemblyGroup = anchor?.parent;

        if (!anchor || !cardHost || !assemblyGroup) return;

        const { bounds, point, cameraPosition } = projection;

        // Measure the viewing angle relative to the rotating printer.
        camera.getWorldPosition(cameraPosition);
        assemblyGroup.worldToLocal(cameraPosition);

        const angleFromFront = Math.atan2(
            Math.abs(cameraPosition.x),
            cameraPosition.z
        );

        const horizontalDistance = Math.hypot(
            cameraPosition.x,
            cameraPosition.z
        );

        const elevation = Math.atan2(
            Math.abs(cameraPosition.y - anchor.position.y),
            horizontalDistance
        );

        const isMobileCanvas = size.width < 768;
        const maxAngleRad = ((isMobileCanvas ? 46 : 35) * Math.PI) / 180;
        const isFrontView =
            angleFromFront <= maxAngleRad &&
            elevation <= maxAngleRad;
        const visibility = isFrontView ? "visible" : "hidden";

        if (cardHost.style.visibility !== visibility) {
            cardHost.style.visibility = visibility;
        }

        if (markerRef.current) {
            if (isMobileCanvas && isFrontView) {
                anchor.getWorldPosition(point);
                const camDist = camera.position.distanceTo(point);
                const markerScale = Math.min(
                    1.15,
                    Math.max(0.55, camDist / 2.85)
                );
                markerRef.current.style.transform = `scale(${markerScale.toFixed(3)})`;
            } else if (markerRef.current.style.transform) {
                markerRef.current.style.transform = "";
            }
        }

        if (!isFrontView || !isCardOpen || !assemblyModel) return;

        bounds.setFromObject(assemblyModel);
        if (bounds.isEmpty()) return;

        anchor.getWorldPosition(point).project(camera);
        const markerX = point.x;
        const markerY = point.y;

        let effectiveOpensLeft = opensLeft;
        const markerScreenX = (markerX + 1) * 0.5 * size.width;
        const markerScreenY = (1 - markerY) * 0.5 * size.height;
        const spaceLeft = markerScreenX - 8;
        const spaceRight = size.width - markerScreenX - 8;

        if (isMobileCanvas) {
            if (effectiveOpensLeft && spaceLeft < 130 && spaceRight > spaceLeft) {
                effectiveOpensLeft = false;
            } else if (
                !effectiveOpensLeft &&
                spaceRight < 130 &&
                spaceLeft > spaceRight
            ) {
                effectiveOpensLeft = true;
            }
        }

        const nextOpensLeftAttr = effectiveOpensLeft ? "true" : "false";
        if (cardHost.dataset.opensLeft !== nextOpensLeftAttr) {
            cardHost.dataset.opensLeft = nextOpensLeftAttr;
        }

        let edgeX = markerX;

        for (const [x, y, z] of BOX_CORNERS) {
            point
                .set(
                    x ? bounds.max.x : bounds.min.x,
                    y ? bounds.max.y : bounds.min.y,
                    z ? bounds.max.z : bounds.min.z
                )
                .project(camera);

            edgeX = effectiveOpensLeft
                ? Math.min(edgeX, point.x)
                : Math.max(edgeX, point.x);
        }

        const markerRadius = isMobileCanvas ? 5 : MARKER_RADIUS;
        const cardGap = isMobileCanvas ? 6 : CARD_GAP;
        const minLineWidth = isMobileCanvas ? 8 : 20;

        const distanceToEdge = Math.abs(edgeX - markerX) * size.width / 2;
        const desiredWidth = Math.max(
            minLineWidth,
            Math.ceil(distanceToEdge + cardGap - markerRadius)
        );

        let finalWidth = desiredWidth;
        if (isMobileCanvas) {
            const availSide = effectiveOpensLeft ? spaceLeft : spaceRight;
            const maxLineForViewport = Math.max(8, Math.floor(availSide - 134));
            finalWidth = Math.min(desiredWidth, maxLineForViewport);

            const minY = 26;
            const maxY = Math.max(minY, size.height - 26);
            const clampedY = Math.min(maxY, Math.max(minY, markerScreenY));
            const shiftY = Math.round(clampedY - markerScreenY);
            cardHost.style.setProperty("--hotspot-card-y", `${shiftY}px`);
        } else if (cardHost.style.getPropertyValue("--hotspot-card-y")) {
            cardHost.style.removeProperty("--hotspot-card-y");
        }

        const lineWidth = `${finalWidth}px`;

        if (cardHost.style.getPropertyValue("--hotspot-line-width") !== lineWidth) {
            cardHost.style.setProperty("--hotspot-line-width", lineWidth);
        }
    });

    function closeCard() {
        closeHotspot();
        markerRef.current?.focus();
    }

    return (
        <group ref={anchorRef} position={position}>
            <Html
                center
                occlude={false}
                zIndexRange={isCardOpen ? [110, 101] : [100, 0]}
                style={{ pointerEvents: "none" }}
            >
                <div
                    ref={cardHostRef}
                    data-opens-left={opensLeft ? "true" : "false"}
                    className="group/host relative h-8 w-8 md:h-10 md:w-10"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => {
                        if (event.key === "Escape" && isCardOpen) {
                            event.stopPropagation();
                            closeCard();
                        }
                    }}
                >
                    <button
                        ref={markerRef}
                        type="button"
                        title={hotspot.title}
                        aria-label={hotspot.title}
                        aria-expanded={isConfiguredMarker ? isCardOpen : undefined}
                        aria-pressed={isConfiguredMarker ? undefined : isSelected}
                        onClick={() => {
                            if (isCardOpen) {
                                closeCard();
                            } else {
                                selectHotspot(hotspot.id);
                            }
                        }}
                        className="
                            group pointer-events-auto grid h-8 w-8
                            place-items-center rounded-md md:h-10 md:w-10
                            focus-visible:outline-2 focus-visible:outline-[#d71920]
                        "
                    >
                        <span
                            aria-hidden="true"
                            className={`
                                grid h-2.5 w-2.5 place-items-center rounded-[2px]
                                border text-[8px] font-bold leading-none
                                shadow-[0_1px_2px_rgba(0,0,0,0.28)]
                                md:h-3.5 md:w-3.5 md:rounded-[3px] md:text-[10px] md:shadow-[0_1px_3px_rgba(0,0,0,0.3)]
                                ${isSelected
                                    ? "border-[#d71920] bg-[#d71920] text-white"
                                    : "border-gray-200 bg-white text-[#d71920] group-hover:border-[#d71920]"
                                }
                            `}
                        >
                            +
                        </span>
                    </button>

                    {isCardOpen && (
                        <ConfiguredHotspotCard
                            hotspot={hotspot}
                            opensLeft={opensLeft}
                            onClose={closeCard}
                        />
                    )}
                </div>
            </Html>
        </group>
    );
}