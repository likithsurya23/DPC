import { Router } from "express";

import {
    getAllActiveCatalogProducts,
    getCatalogProductById,
} from "../repositories/catalogRepository.js";

const router = Router();

router.get("/", async (req, res) => {
    try {
        const catalogProducts = await getAllActiveCatalogProducts();
        res.set("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
        return res.json({
            success: true,
            data: catalogProducts,
        });
    } catch (error) {
        console.error("[Products] Failed to load products:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to load products.",
        });
    }
});

router.get("/:id", async (req, res) => {
    try {
        const product = await getCatalogProductById(req.params.id);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found",
            });
        }

        res.set("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
        return res.json({
            success: true,
            data: product,
        });
    } catch (error) {
        console.error(
            `[Products] Failed to load product "${req.params.id}":`,
            error.message
        );
        return res.status(500).json({
            success: false,
            message: "Unable to load product.",
        });
    }
});

export default router;
