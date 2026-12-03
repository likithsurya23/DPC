import mongoose from "mongoose";

const accessoryHotspotSchema = new mongoose.Schema(
    {
        id: { type: String, required: true, trim: true },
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

const accessorySchema = new mongoose.Schema(
    {
        accessoryId: {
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
        type: {
            type: String,
            default: "accessory",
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
        modelURL: {
            type: String,
            required: true,
            trim: true,
        },
        specifications: {
            type: mongoose.Schema.Types.Mixed,
            default: () => ({}),
        },
        hotspots: {
            type: [accessoryHotspotSchema],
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
        collection: "accessories",
        timestamps: true,
        versionKey: false,
    }
);

const Accessory =
    mongoose.models.Accessory || mongoose.model("Accessory", accessorySchema);

export default Accessory;
