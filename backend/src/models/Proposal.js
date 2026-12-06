import mongoose from "mongoose";

const proposalSchema = new mongoose.Schema(
    {
        proposalId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        accessToken: {
            type: String,
            required: true,
            select: false,
        },
        configurationId: {
            type: String,
            required: true,
            trim: true,
            index: true,
        },
        productId: {
            type: String,
            required: true,
            trim: true,
        },
        accessoryIds: {
            type: [String],
            default: () => [],
        },
        customerName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },
        companyName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 140,
        },
        customerEmail: {
            type: String,
            default: "",
            trim: true,
            maxlength: 160,
        },
        salesRepName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },
        quantity: {
            type: Number,
            required: true,
            min: 1,
            max: 999,
        },
        remarks: {
            type: String,
            default: "",
            trim: true,
            maxlength: 1000,
        },
        unitBasePrice: {
            type: Number,
            default: null,
        },
        unitAccessorySubtotal: {
            type: Number,
            default: null,
        },
        unitPrice: {
            type: Number,
            default: null,
        },
        estimatedTotal: {
            type: Number,
            default: null,
        },
        currency: {
            type: String,
            default: "INR",
            trim: true,
        },
        usesSamplePricing: {
            type: Boolean,
            default: false,
        },
        preparedAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        collection: "proposals",
        timestamps: false,
        versionKey: false,
    }
);

const Proposal =
    mongoose.models.Proposal || mongoose.model("Proposal", proposalSchema);

export default Proposal;
