const jwt = require('jsonwebtoken');
const User = require('../models/User');

// All permissions set to true for admin
const ALL_PERMISSIONS = {
    employees: { view: true, create: true, edit: true, delete: true },
    attendance: { view: true, edit: true, addCustomAttendance: true, userIds: [], allUsers: true },
    biometrics: { remove: true },
    leaves: { view: true, approve: true },
    payroll: { view: true, edit: true }
};

const protect = async (req, res, next) => {
    let token;

    const roleContext = req.headers['x-role-context'];

    // 1. Check Authorization header (Standard for scripts/mobile)
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        token = req.headers.authorization.split(' ')[1];
    } 
    // 2. Check cookies (Standard for browsers)
    else if ((roleContext === 'Admin' || roleContext === 'SuperAdmin') && req.cookies.jwt_admin) {
        token = req.cookies.jwt_admin;
    } else if (roleContext === 'Employee' && req.cookies.jwt_employee) {
        token = req.cookies.jwt_employee;
    } else {
        // Fallback: order of priority for cookies
        token = req.cookies.jwt_admin || req.cookies.jwt_employee;
    }

    if (token) {
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret123');
            req.user = await User.findById(decoded.id).select('-password');
            if (!req.user || req.user.status === 'Deleted') {
                return res.status(401).json({ message: 'Not authorized, user unavailable' });
            }

            // Attach permissions to req.user
            if (req.user) {
                if (req.user.role === 'Admin') {
                    req.user.permissions = ALL_PERMISSIONS;
                } else if (req.user.role === 'SuperAdmin') {
                    // Linked SuperAdmins with an assigned custom role use its permissions.
                    if (!req.user.customRole) req.user.permissions = ALL_PERMISSIONS;
                } else {
                    // Regular employee
                    req.user.permissions = null;
                }

                // TENANCY: Attach scoped adminId to the request for easy filtering
                // A SuperAdmin linked to a tenant operates within that tenant.
                // Unlinked SuperAdmins and regular Admins own their tenant.
                req.adminId = req.user.role === 'SuperAdmin'
                    ? (req.user.adminId || req.user._id)
                    : req.user.role === 'Admin'
                        ? req.user._id
                        : req.user.adminId;
            }

            next();
        } catch (error) {
            console.error('Token verification failed:', error);
            res.status(401).json({ message: 'Not authorized, token failed' });
        }
    } else {
        res.status(401).json({ message: 'Not authorized, no token' });
    }
};

const admin = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ message: 'Not authorized' });
    }

    if (req.user.role === 'Admin' || req.user.role === 'SuperAdmin') {
        next();
    } else {
        res.status(403).json({ message: 'Not authorized as an admin' });
    }
};

/**
 * Middleware factory — checks that the authenticated admin has a specific permission.
 * @param {string} module - e.g. 'employees', 'leaves', 'attendance'
 * @param {string} action - e.g. 'view', 'edit', 'delete', 'approve', 'create'
 */
const requirePermission = (module, action) => (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ message: 'Not authorized' });
    }

    // Admins pass everything
    if (req.user.role === 'Admin' || (req.user.role === 'SuperAdmin' && !req.user.customRole)) {
        return next();
    }

    // Check specific permission (usually for sub-roles, but here simplified)
    const perms = req.user.permissions;
    if (module === 'employees' && action === 'view' && perms?.attendance?.addCustomAttendance) {
        return next();
    }
    if (perms && perms[module] && perms[module][action]) {
        return next();
    }

    return res.status(403).json({
        message: `You do not have permission to perform this action (${module}.${action})`
    });
};

module.exports = { protect, admin, requirePermission };
