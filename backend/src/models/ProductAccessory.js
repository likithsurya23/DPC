import mongoose from "mongoose";

const vector3Validator = {
    validator: (value) =>
        Array.isArray(value) &&
        value.length === 3 &&
        value.every((n) => typeof n === "number" && Number.isFinite(n)),
    message: "Vector3 field must be a 3-element numeric array.",
};

const attachmentSchema = new mongoose.Schema(
    {
        position: {
            type: [Number],
            default: () => [0, 0, 0],
            validate: vector3Validator,
        },
        rotation: {
            type: [Number],
            default: () => [0, 0, 0],
            validate: vector3Validator,
        },
        scale: {
            type: Number,
            default: 1,
            min: 0,
        },
    },
    { _id: false }
);

const productAccessorySchema = new mongoose.Schema(
    {
        productId: {
            type: String,
            required: true,
            trim: true,
        },
        accessoryId: {
            type: String,
            required: true,
            trim: true,
        },
        attachment: {
            type: attachmentSchema,
            default: () => ({
                position: [0, 0, 0],
                rotation: [0, 0, 0],
                scale: 1,
            }),
        },
        exclusiveGroup: {
            type: String,
            default: null,
            trim: true,
        },
        requires: {
            type: [String],
            default: () => [],
        },
        excludes: {
            type: [String],
            default: () => [],
        },
        isActive: {
            type: Boolean,
            default: true,
            index: true,
        },
    },
    {
        collection: "product_accessories",
        timestamps: false,
        versionKey: false,
    }
);

productAccessorySchema.index(
    { productId: 1, accessoryId: 1 },
    { unique: true, name: "uniq_product_accessory" }
);

const ProductAccessory =
    mongoose.models.ProductAccessory ||
    mongoose.model("ProductAccessory", productAccessorySchema);

export default ProductAccessory;
