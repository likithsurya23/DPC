import mongoose from "mongoose";

const configurationSchema = new mongoose.Schema(
    {
        configurationId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        productId: {
            type: String,
            required: true,
            trim: true,
            index: true,
        },
        accessoryIds: {
            type: [String],
            default: () => [],
        },
        productAssetVersion: {
            type: String,
            required: true,
            trim: true,
        },
        accessoryAssetVersions: {
            type: Map,
            of: String,
            default: () => ({}),
        },
        assemblyVersion: {
            type: String,
            required: true,
            trim: true,
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        collection: "configurations",
        timestamps: false,
        versionKey: false,
    }
);

const Configuration =
    mongoose.models.Configuration ||
    mongoose.model("Configuration", configurationSchema);

export default Configuration;
