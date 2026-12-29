const mongoose = require('mongoose');

const customRoleSchema = new mongoose.Schema({
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    permissions: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });

customRoleSchema.index({ adminId: 1, name: 1 }, { unique: true });
module.exports = mongoose.model('CustomRole', customRoleSchema);
