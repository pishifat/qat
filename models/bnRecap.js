const mongoose = require('mongoose');

const bnRecapSchema = new mongoose.Schema({
    user: { type: 'ObjectId', ref: 'User', required: true },
    year: { type: Number, required: true },
    status: { type: String, enum: ['queued', 'processing', 'done', 'failed'], required: true },
    version: { type: Number },
    isPublic: { type: Boolean, default: false },
    requestedBy: { type: 'ObjectId', ref: 'User' },
    isBulk: { type: Boolean }, // unset rather than false, so personal requests sort first
    error: { type: String },
    queuedAt: { type: Date },
    startedAt: { type: Date },
    completedAt: { type: Date },
    stats: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true }, collection: 'bnrecaps' });

bnRecapSchema.index({ user: 1, year: 1 }, { unique: true });
bnRecapSchema.index({ status: 1, isBulk: 1, queuedAt: 1 });
bnRecapSchema.index({ status: 1, completedAt: -1 });
bnRecapSchema.index({ requestedBy: 1, status: 1 });

/**
 * @type {import('./interfaces/bnRecap').default}
 */
const BnRecap = mongoose.model('BnRecap', bnRecapSchema);

module.exports = BnRecap;
