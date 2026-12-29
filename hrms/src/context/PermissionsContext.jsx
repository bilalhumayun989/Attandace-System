import React, { createContext, useContext } from 'react';
import { useAuth } from './AuthContext';

const PermissionsContext = createContext({});

// Default ALL permissions for Admin
const ALL_PERMISSIONS = {
    dashboard: { view: true },
    employees: { view: true, create: true, edit: true, delete: true },
    attendance: { view: true, edit: true, addCustomAttendance: true, allUsers: true, userIds: [] },
    biometrics: { remove: true },
    payroll: { view: true, edit: true },
    leaves: { view: true, edit: true }
};

export const PermissionsProvider = ({ children }) => {
    const { adminUser } = useAuth();

    // Derive state synchronously to prevent race conditions during Auth loading
    let permissions = null;
    let isOwner = false;

    if (adminUser) {
        if (adminUser.role === 'Admin' || adminUser.role === 'SuperAdmin') {
            isOwner = adminUser.role === 'Admin' || (adminUser.role === 'SuperAdmin' && !adminUser.customRole);
            permissions = isOwner ? ALL_PERMISSIONS : (adminUser.permissions || {});
        } else {
            // Regular Employee or fallback
            permissions = null;
            isOwner = false;
        }
    }

    const can = (module, action) => {
        if (isOwner) return true;
        if (!permissions || !permissions[module]) return false;
        return !!permissions[module][action];
    };

    const hasAnyAdminPermission = () => {
        if (isOwner) return true;
        if (!permissions) return false;
        return Object.values(permissions).some(
            (modulePerms) => Object.values(modulePerms).some(value => value === true)
        );
    };

    return (
        <PermissionsContext.Provider value={{ permissions, can, isOwner, hasAnyAdminPermission }}>
            {children}
        </PermissionsContext.Provider>
    );
};

export const usePermissions = () => useContext(PermissionsContext);
