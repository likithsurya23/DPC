import { APP_CONFIG } from "@/config/appConfig";
import { getAssetURL } from "@/config/apiConfig";

export const LANDING_SHOWCASE_URL = getAssetURL(
    `${APP_CONFIG.api.assetsRoute}/models/products/Landing-Showcase-TU11.glb`
);

export const LANDING_ACCESSORY_IDS = [
    "tray-de12",
    "finisher-fn15",
    "large-capacitor-lc10",
    "bp-tr12",
];

export const LANDING_SCENE_CONFIG = {
    room: {
        centerZ: 2.2,
        radius: 6.0,
        wallHeight: 3.4,
        arcHalfAngle: 1.18,
    },

    platform: {
        radiusTop: 1.02,
        radiusBottom: 1.06,
        height: 0.15,
    },

    printer: {
        baseRotationY: -0.1,
        scale: 1,
    },

    colors: {
        background: "#f4f5f7",
        wallWhite: "#f7f8fa",
        floorWhite: "#f0f2f5",
        redPrimary: "#c90d14",
        redDeep: "#9b070c",
        redBright: "#e01a22",
        ledWhite: "#ffffff",
        ledPinkTint: "#ffd4d6",
        podiumDeck: "#eaecf0",
    },

    layouts: {
        desktop: {
            showcaseX: 0.9,
            printerScale: 1,
            cameraPosition: [0, 0.78, 4.32],
            cameraTarget: [0, 0.78, 0],
            introStartPosition: [0.2, 0.9, 5.35],
            introStartTarget: [0.12, 0.9, 0],
            pushInPosition: [0.85, 0.74, 2.25],
            pushInTarget: [0.9, 0.74, 0],
            fov: 35,
            parallax: { x: 0.14, y: 0.06 },
        },
        tablet: {
            showcaseX: 0.72,
            printerScale: 0.92,
            cameraPosition: [0, 0.82, 4.8],
            cameraTarget: [0, 0.82, 0],
            introStartPosition: [0.18, 0.94, 5.8],
            introStartTarget: [0.1, 0.94, 0],
            pushInPosition: [0.68, 0.76, 2.55],
            pushInTarget: [0.72, 0.76, 0],
            fov: 38,
            parallax: { x: 0.1, y: 0.05 },
        },
        tabletPortrait: {
            showcaseX: 0,
            printerScale: 0.9,
            cameraPosition: [0, 0.74, 5.05],
            cameraTarget: [0, 0.56, 0],
            introStartPosition: [0, 0.9, 6.0],
            introStartTarget: [0, 0.68, 0],
            pushInPosition: [0, 0.72, 2.7],
            pushInTarget: [0, 0.56, 0],
            fov: 40,
            parallax: { x: 0.06, y: 0.04 },
        },
        mobileLandscape: {
            showcaseX: 0.78,
            printerScale: 0.78,
            cameraPosition: [0, 0.66, 4.45],
            cameraTarget: [0, 0.52, 0],
            introStartPosition: [0.14, 0.8, 5.3],
            introStartTarget: [0.08, 0.6, 0],
            pushInPosition: [0.74, 0.64, 2.45],
            pushInTarget: [0.78, 0.52, 0],
            fov: 40,
            parallax: { x: 0.05, y: 0.03 },
        },
        mobile: {
            showcaseX: 0,
            printerScale: 0.64,
            platformScale: 0.64,
            cameraPosition: [0, 0.88, 4.86],
            cameraTarget: [0, 0.88, 0],
            introStartPosition: [0, 1.04, 5.8],
            introStartTarget: [0, 0.96, 0],
            pushInPosition: [0, 0.84, 2.55],
            pushInTarget: [0, 0.84, 0],
            fov: 40,
            parallax: { x: 0.05, y: 0.03 },
        },
    },
};

export function getViewportLayout(width, height = 900) {
    if (width < 768) {
        return height > 0 && height <= 520 ? "mobileLandscape" : "mobile";
    }
    if (width < 1100) {
        return height > width ? "tabletPortrait" : "tablet";
    }
    return "desktop";
}

export function getResponsiveLayoutConfig(
    viewportMode,
    width = 1440,
    height = 900
) {
    const base = LANDING_SCENE_CONFIG.layouts[viewportMode];
    if (viewportMode !== "mobile") {
        return base;
    }

    const safeWidth = Math.max(280, width || 390);
    const safeHeight = Math.max(521, height || 844);
    const aspect = Math.max(0.38, Math.min(0.85, safeWidth / safeHeight));

    const showcaseScale = 0.64;
    const fov = 40;
    const halfTan = Math.tan((fov * Math.PI) / 360);
    const targetHalfWidth = 0.82;
    const halfHeightAtZ0 = Math.max(1.56, targetHalfWidth / aspect);
    const camZ = halfHeightAtZ0 / halfTan;

    const platformBottomY =
        -LANDING_SCENE_CONFIG.platform.height * showcaseScale;
    const camY = 0.56 * halfHeightAtZ0 + platformBottomY;

    const wallScale = (camZ + 3.25) / camZ;
    const yTopAtWall = camY + halfHeightAtZ0 * wallScale;
    const ceilingY = yTopAtWall - 0.34;
    const wallHeight = ceilingY - platformBottomY + 0.7;

    return {
        ...base,
        showcaseX: 0,
        printerScale: showcaseScale,
        platformScale: showcaseScale,
        cameraPosition: [0, camY, camZ],
        cameraTarget: [0, camY, 0],
        introStartPosition: [0, camY + 0.16, camZ + 0.95],
        introStartTarget: [0, camY + 0.08, 0],
        pushInPosition: [0, camY - 0.04, camZ * 0.52],
        pushInTarget: [0, camY - 0.04, 0],
        fov,
        ceilingY,
        wallHeight,
        floorY: platformBottomY,
        isPortraitMobile: true,
    };
}
