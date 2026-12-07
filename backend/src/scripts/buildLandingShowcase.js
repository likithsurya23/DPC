import path from "node:path";
import { fileURLToPath } from "node:url";
import { stat, writeFile } from "node:fs/promises";

import { Document, NodeIO, getBounds } from "@gltf-transform/core";
import { KHRONOS_EXTENSIONS } from "@gltf-transform/extensions";
import {
    dedup,
    mergeDocuments,
    prune,
    quantize,
    unpartition,
} from "@gltf-transform/functions";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODELS_DIR = path.resolve(__dirname, "../../assets/models");
const OUTPUT_PATH = path.join(MODELS_DIR, "products/Landing-Showcase-TU11.glb");

const LANDING_PARTS = [
    { id: "base-tu11", file: "products/Base-Model-TU11.glb" },
    { id: "tray-de12", file: "accessories/TRAY-DE12.glb" },
    { id: "finisher-fn15", file: "accessories/Finisher-FN15.glb" },
    { id: "large-capacitor-lc10", file: "accessories/Large-Capacitor-LC10.glb" },
    { id: "bp-tr12", file: "accessories/BP-TR12.glb" },
];

async function buildLandingShowcase() {
    const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);
    const document = new Document();
    const targetScene = document.createScene("Landing Showcase");
    document.getRoot().setDefaultScene(targetScene);

    const assemblyNode = document.createNode("Printer Assembly");
    targetScene.addChild(assemblyNode);

    let totalSourceBytes = 0;
    const partNodes = [];

    for (const part of LANDING_PARTS) {
        const fullPath = path.join(MODELS_DIR, part.file);
        const info = await stat(fullPath);
        totalSourceBytes += info.size;

        const sourceDoc = await io.read(fullPath);
        const sourceScene =
            sourceDoc.getRoot().getDefaultScene() ||
            sourceDoc.getRoot().listScenes()[0];

        if (!sourceScene) {
            throw new Error(`Missing default scene in ${part.file}`);
        }

        const map = mergeDocuments(document, sourceDoc);
        const importedScene = map.get(sourceScene);

        const partNode = document.createNode(part.id);
        for (const child of importedScene.listChildren()) {
            partNode.addChild(child);
        }
        assemblyNode.addChild(partNode);
        partNodes.push({ id: part.id, node: partNode });

        for (const scene of document.getRoot().listScenes()) {
            if (scene !== targetScene) {
                scene.dispose();
            }
        }
    }

    // Ground assembly vertically (min.y = 0) and center X/Z using the floor-standing
    // footprint (excluding upper exit tray bp-tr12) to match PrinterModel.jsx exactly.
    const fullBounds = getBounds(targetScene);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const { id, node } of partNodes) {
        if (id === "bp-tr12") continue;
        const b = getBounds(node);
        minX = Math.min(minX, b.min[0]);
        maxX = Math.max(maxX, b.max[0]);
        minZ = Math.min(minZ, b.min[2]);
        maxZ = Math.max(maxZ, b.max[2]);
    }

    const centerX = Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0;
    const centerZ = Number.isFinite(minZ) ? (minZ + maxZ) * 0.5 : 0;
    const minY = Number.isFinite(fullBounds.min[1]) ? fullBounds.min[1] : 0;

    assemblyNode.setTranslation([-centerX, -minY, -centerZ]);

    await document.transform(
        unpartition(),
        dedup(),
        prune(),
        quantize()
    );

    const binary = await io.writeBinary(document);
    await writeFile(OUTPUT_PATH, binary);

    const savedBytes = totalSourceBytes - binary.byteLength;
    const pct = ((savedBytes / totalSourceBytes) * 100).toFixed(1);

    console.log(
        `[LandingGLB] Built ${OUTPUT_PATH}\n` +
            `  Source (5 GLBs): ${(totalSourceBytes / 1024).toFixed(1)} KB\n` +
            `  Optimized (1 GLB): ${(binary.byteLength / 1024).toFixed(1)} KB (-${pct}%)`
    );
}

buildLandingShowcase().catch((err) => {
    console.error("[LandingGLB] Build failed:", err);
    process.exit(1);
});
