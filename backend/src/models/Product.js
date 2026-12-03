import mongoose from "mongoose";

const hotspotSchema = new mongoose.Schema(
    {
        id: { type: String, required: true, trim: true },
        number: { type: Number, required: true },
        title: { type: String, required: true, trim: true },
        description: { type: String, default: "" },
        anchor: {
            type: [Number],
            required: true,
            validate: {
                validator: (value) =>
                    Array.isArray(value) && value.length === 3,
                message: "Hotspot anchor must be a 3-element [x, y, z] array.",
            },
        },
        videoURL: { type: String, default: null },
    },
    { _id: false }
);

const dimensionsSchema = new mongoose.Schema(
    {
        width: { type: Number, min: 0, default: 0 },
        height: { type: Number, min: 0, default: 0 },
        depth: { type: Number, min: 0, default: 0 },
        unit: { type: String, default: "m", trim: true },
    },
    { _id: false }
);

const productSchema = new mongoose.Schema(
    {
        productId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
        },
        series: {
            type: String,
            default: "",
            trim: true,
        },
        description: {
            type: String,
            default: "",
        },
        price: {
            type: Number,
            min: 0,
            default: null,
        },
        currency: {
            type: String,
            default: "USD",
            trim: true,
        },
        modelURL: {
            type: String,
            required: true,
            trim: true,
        },
        specifications: {
            type: mongoose.Schema.Types.Mixed,
            default: () => ({}),
        },
        dimensions: {
            type: dimensionsSchema,
            default: () => ({ width: 0, height: 0, depth: 0, unit: "m" }),
        },
        hotspots: {
            type: [hotspotSchema],
            default: () => [],
        },
        modelVersion: {
            type: String,
            default: "1.0.0",
            trim: true,
        },
        isActive: {
            type: Boolean,
            default: true,
            index: true,
        },
    },
    {
        collection: "products",
        timestamps: true,
        versionKey: false,
    }
);

const Product =
    mongoose.models.Product || mongoose.model("Product", productSchema);

export default Product;
