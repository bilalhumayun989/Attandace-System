const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
    {
        employeeId: {
            type: String,
            required: true,
            unique: true,
        },
        name: {
            type: String,
            required: true,
        },
        email: {
            type: String,
            required: false,
        },

        password: {
            type: String,
            required: true,
        },
        role: {
            type: String,
            required: true,
            default: 'Employee',
        },
        department: {
            type: String,
            required: true,
        },

        status: {
            type: String,
            required: true,
            default: 'Active',
        },
        joinDate: {
            type: String,
            required: true,
            default: () => new Date().toISOString().split('T')[0],
        },
        salary: {
            type: Number,
            default: 0,
        },
        phone: {
            type: String,
            default: '',
        },
        address: {
            type: String,
            default: '',
        },
        bio: {
            type: String,
            default: '',
        },
        leaveQuota: {
            type: Number,
            default: 0,
        },
        offDays: {
            type: [Number],
            default: [5], // Default Friday off (5 = Friday)
        },
        vacations: {
            type: [String], // Array of 'YYYY-MM-DD' strings
            default: [],
        },
        extraHourlyRate: {
            type: Number,
            default: 0,
        },
        isOvertimeAllowed: {
            type: Boolean,
            default: false,
        },
        shortTimeHourlyRate: {
            type: Number,
            default: 0, // 0 means use standard per-minute calculation
        },
        title: {
            type: String,
            default: '',
        },
        customRole: { type: String, default: '' },
        permissions: { type: require('mongoose').Schema.Types.Mixed, default: null },
        adminId: {

            type: require('mongoose').Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
        faceDescriptors: {
            type: [[Number]],
            default: [],
        },
        fingerprintTemplate: {
            type: String,
            default: null,
        },
        faceEnrolled: {
            type: Boolean,
            default: false,
        },
        isVerified: {
            type: Boolean,
            default: false,
        },
        verificationToken: {
            type: String,
            default: null,
        },
        resetPasswordToken: {
            type: String,
            default: null,
        },
        resetPasswordExpire: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);



// Staff lists are scoped to a tenant and sorted by newest employee.
userSchema.index({ adminId: 1, createdAt: -1 });

const User = mongoose.model('User', userSchema);

module.exports = User;
