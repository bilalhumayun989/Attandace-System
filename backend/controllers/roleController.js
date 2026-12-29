const CustomRole = require('../models/CustomRole');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const ownerOnly = (req, res) => {
    if (req.user?.role === 'Admin' || (req.user?.role === 'SuperAdmin' && !req.user.customRole)) return true;
    res.status(403).json({ message: 'Only the tenant owner can manage roles' });
    return false;
};

const listRoles = async (req, res) => {
    if (!ownerOnly(req, res)) return;
    const [roles, users] = await Promise.all([
        CustomRole.find({ adminId: req.adminId }).sort({ name: 1 }).lean(),
        User.find({ adminId: req.adminId, role: 'SuperAdmin', _id: { $ne: req.adminId }, status: { $ne: 'Deleted' } }).select('_id name email customRole').lean()
    ]);
    res.json({ roles, users });
};

const saveRole = async (req, res) => {
    if (!ownerOnly(req, res)) return;
    const { name, permissions, roleId } = req.body || {};
    if (!name?.trim() || !permissions) return res.status(400).json({ message: 'Role name and permissions are required' });
    try {
        const previousRole = roleId ? await CustomRole.findOne({ _id: roleId, adminId: req.adminId }) : null;
        if (roleId && !previousRole) return res.status(404).json({ message: 'Role not found' });
        const existingName = await CustomRole.findOne({ adminId: req.adminId, name: name.trim(), ...(roleId ? { _id: { $ne: roleId } } : {}) });
        if (existingName) return res.status(409).json({ message: 'A role with this name already exists' });
        const role = await CustomRole.findOneAndUpdate(
            roleId ? { _id: roleId, adminId: req.adminId } : { adminId: req.adminId, name: name.trim() },
            { $set: { permissions } },
            { upsert: true, new: true, runValidators: true }
        );
        const roleNames = [...new Set([role.name, previousRole?.name].filter(Boolean))];
        await User.updateMany({ adminId: req.adminId, role: 'SuperAdmin', customRole: { $in: roleNames } }, { $set: { customRole: role.name, permissions } });
        res.json({ role });
    } catch (error) {
        res.status(500).json({ message: 'Could not save role', error: error.message });
    }
};

const deleteRole = async (req, res) => {
    if (!ownerOnly(req, res)) return;
    const role = await CustomRole.findOneAndDelete({ _id: req.params.roleId, adminId: req.adminId });
    if (!role) return res.status(404).json({ message: 'Role not found' });
    await User.updateMany({ adminId: req.adminId, role: 'SuperAdmin', customRole: role.name }, { $set: { customRole: 'Unassigned', permissions: {} } });
    res.json({ message: 'Role deleted and assigned users were disabled' });
};

const updateAssignments = async (req, res) => {
    if (!ownerOnly(req, res)) return;
    const { userIds } = req.body || {};
    if (!Array.isArray(userIds)) return res.status(400).json({ message: 'Select users to assign' });
    const role = await CustomRole.findOne({ _id: req.params.roleId, adminId: req.adminId });
    if (!role) return res.status(404).json({ message: 'Role not found' });
    const validUsers = await User.find({ _id: { $in: userIds, $ne: req.adminId }, adminId: req.adminId, role: 'SuperAdmin', status: { $ne: 'Deleted' } }).distinct('_id');
    if (validUsers.length !== new Set(userIds.map(String)).size) return res.status(400).json({ message: 'Select only linked active admin users' });
    await User.updateMany({ adminId: req.adminId, role: 'SuperAdmin', customRole: role.name }, { $set: { customRole: 'Unassigned', permissions: {} } });
    await User.updateMany({ _id: { $in: validUsers }, adminId: req.adminId }, { $set: { customRole: role.name, permissions: role.permissions } });
    res.json({ assignedCount: validUsers.length });
};

const updateRoleUser = async (req, res) => {
    if (!ownerOnly(req, res)) return;
    const user = await User.findOne({ _id: req.params.userId, adminId: req.adminId, role: 'SuperAdmin', _id: { $ne: req.adminId } });
    if (!user) return res.status(404).json({ message: 'User account not found' });
    const { name, email, password } = req.body || {};
    if (name !== undefined) {
        if (!String(name).trim()) return res.status(400).json({ message: 'Name is required' });
        user.name = String(name).trim();
    }
    if (email !== undefined) {
        const cleanEmail = String(email).trim().toLowerCase();
        if (!cleanEmail.includes('@')) return res.status(400).json({ message: 'Enter a valid email address' });
        const duplicate = await User.findOne({ email: cleanEmail, _id: { $ne: user._id } });
        if (duplicate) return res.status(409).json({ message: 'An account with this email already exists' });
        user.email = cleanEmail;
    }
    if (password) {
        if (password.length < 8) return res.status(400).json({ message: 'Password must have at least 8 characters' });
        user.password = await bcrypt.hash(password, await bcrypt.genSalt(10));
    }
    await user.save();
    res.json({ _id: user._id, name: user.name, email: user.email, customRole: user.customRole });
};

const deleteRoleUser = async (req, res) => {
    if (!ownerOnly(req, res)) return;
    const user = await User.findOneAndDelete({ _id: req.params.userId, adminId: req.adminId, role: 'SuperAdmin', _id: { $ne: req.adminId } });
    if (!user) return res.status(404).json({ message: 'User account not found' });
    res.json({ message: 'User account deleted' });
};

const createRoleUser = async (req, res) => {
    if (!ownerOnly(req, res)) return;
    const { name, email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!name?.trim() || !cleanEmail.includes('@') || !password || password.length < 8) {
        return res.status(400).json({ message: 'Enter a name, valid email, and password with at least 8 characters' });
    }
    try {
        if (await User.findOne({ email: { $regex: new RegExp(`^${cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } })) {
            return res.status(409).json({ message: 'An account with this email already exists' });
        }
        const salt = await bcrypt.genSalt(10);
        const user = await User.create({
            employeeId: `ADMIN-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
            name: name.trim(),
            email: cleanEmail,
            password: await bcrypt.hash(password, salt),
            role: 'SuperAdmin',
            department: 'Administration',
            status: 'Active',
            isVerified: true,
            adminId: req.adminId,
            customRole: 'Unassigned',
            permissions: {}
        });
        res.status(201).json({ _id: user._id, name: user.name, email: user.email, role: user.role, message: 'Role account created. Assign a role before the user signs in.' });
    } catch (error) {
        res.status(500).json({ message: 'Could not create role account', error: error.message });
    }
};

module.exports = { listRoles, saveRole, createRoleUser, deleteRole, updateAssignments, updateRoleUser, deleteRoleUser };
