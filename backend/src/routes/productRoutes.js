import { Router } from "express";
import { loadCatalog } from "../config/arConfig.js";

const router = Router();

router.get("/", (req, res) => {
    const { catalogProducts } = loadCatalog();
    res.json({
        success: true,
        data: catalogProducts,
    });
});

router.get("/:id", (req, res) => {
    const { catalogProducts } = loadCatalog();
    const product = catalogProducts.find(
        (item) => item.id === req.params.id
    );

    if (!product) {
        return res.status(404).json({
            success: false,
            message: "Product not found",
        });
    }

    res.json({
        success: true,
        data: product,
    });
});

export default router;
