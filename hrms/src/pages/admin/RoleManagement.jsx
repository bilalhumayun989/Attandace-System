import React, { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../../config';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { useAuth } from '../../context/AuthContext';
import { X } from 'lucide-react';

const initialPermissions = {
    dashboard: { view: false },
    biometrics: { remove: false },
    employees: { view: false, create: false, edit: false, delete: false },
    payroll: { view: false, edit: false },
    leaves: { view: false, approve: false },
    attendance: { view: false, addCustomAttendance: false, allUsers: false, userIds: [] }
};

const RoleManagement = () => {
    const { adminUser } = useAuth();
    const [name, setName] = useState('');
    const [permissions, setPermissions] = useState(initialPermissions);
    const [roles, setRoles] = useState([]);
    const [users, setUsers] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [employeeSearch, setEmployeeSearch] = useState('');
    const [employeePickerOpen, setEmployeePickerOpen] = useState(false);
    const employeePickerRef = useRef(null);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [newAccount, setNewAccount] = useState({ name: '', email: '', password: '' });
    const [activeTab, setActiveTab] = useState('roles');
    const [roleFormOpen, setRoleFormOpen] = useState(false);
    const [userFormOpen, setUserFormOpen] = useState(false);
    const [editingRoleId, setEditingRoleId] = useState(null);
    const [editingUserId, setEditingUserId] = useState(null);
    const [assignmentRoleId, setAssignmentRoleId] = useState('');
    const [assignmentUsers, setAssignmentUsers] = useState([]);

    const headers = { 'Content-Type': 'application/json', 'X-Role-Context': adminUser?.role || 'Admin' };
    const load = async () => {
        const [roleResponse, employeeResponse] = await Promise.all([
            fetch(`${API_BASE_URL}/roles`, { headers, credentials: 'include' }),
            fetch(`${API_BASE_URL}/users`, { headers, credentials: 'include' })
        ]);
        if (roleResponse.ok) {
            const data = await roleResponse.json();
            setRoles(data.roles || []);
            setUsers(data.users || []);
        }
        if (employeeResponse.ok) setEmployees(await employeeResponse.json());
    };
    useEffect(() => { load().catch(error => setMessage(error.message)); }, []);

    useEffect(() => {
        if (!employeePickerOpen) return undefined;
        const closeOnOutsideClick = event => {
            if (!employeePickerRef.current?.contains(event.target)) setEmployeePickerOpen(false);
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        document.addEventListener('touchstart', closeOnOutsideClick);
        return () => {
            document.removeEventListener('mousedown', closeOnOutsideClick);
            document.removeEventListener('touchstart', closeOnOutsideClick);
        };
    }, [employeePickerOpen]);

    const setPermission = (module, key, value) => setPermissions(current => ({
        ...current,
        [module]: { ...current[module], [key]: value }
    }));
    const checkbox = (label, checked, onChange) => <label className="flex items-center gap-2 rounded-lg border p-3 text-sm"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />{label}</label>;

    const save = async event => {
        event.preventDefault();
        setLoading(true);
        setMessage('');
        try {
            const response = await fetch(`${API_BASE_URL}/roles`, {
                method: 'POST', headers, credentials: 'include',
                body: JSON.stringify({ name, permissions, roleId: editingRoleId || undefined })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || 'Could not save role');
            setMessage('Role saved. Manage user assignments in the Assignments tab.');
            setRoleFormOpen(false);
            setEditingRoleId(null);
            await load();
        } catch (error) { setMessage(error.message); }
        finally { setLoading(false); }
    };

    const edit = role => {
        setEditingRoleId(role._id);
        setRoleFormOpen(true);
        setActiveTab('roles');
        setName(role.name);
        setPermissions({ ...initialPermissions, ...role.permissions });
    };

    const createAccount = async event => {
        event?.preventDefault?.();
        setLoading(true);
        setMessage('');
        try {
            const response = await fetch(`${API_BASE_URL}/roles/users`, {
                method: 'POST', headers, credentials: 'include', body: JSON.stringify(newAccount)
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || 'Could not create account');
            setNewAccount({ name: '', email: '', password: '' });
            await load();
            setMessage(`${data.name} account created. Assign a role in the Assignments tab before they sign in.`);
        } catch (error) { setMessage(error.message); }
        finally { setLoading(false); }
    };

    const removeRole = async role => {
        if (!window.confirm(`Delete role "${role.name}"? Users assigned to it will lose admin access.`)) return;
        const response = await fetch(`${API_BASE_URL}/roles/${role._id}`, { method: 'DELETE', headers, credentials: 'include' });
        const data = await response.json();
        if (!response.ok) return setMessage(data.message || 'Could not delete role');
        setMessage(data.message);
        await load();
    };

    const selectAssignmentRole = roleId => {
        setAssignmentRoleId(roleId);
        const role = roles.find(item => String(item._id) === String(roleId));
        setAssignmentUsers(role ? users.filter(user => user.customRole === role.name).map(user => String(user._id)) : []);
    };

    const saveAssignments = async () => {
        if (!assignmentRoleId) return;
        setLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/roles/${assignmentRoleId}/assignments`, { method: 'PUT', headers, credentials: 'include', body: JSON.stringify({ userIds: assignmentUsers }) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || 'Could not update assignments');
            setMessage(`Role assigned to ${data.assignedCount} user(s).`);
            await load();
        } catch (error) { setMessage(error.message); }
        finally { setLoading(false); }
    };

    const editUser = user => {
        setEditingUserId(user._id);
        setNewAccount({ name: user.name, email: user.email || '', password: '' });
        setUserFormOpen(true);
    };

    const saveUser = async event => {
        event.preventDefault();
        setLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/roles/users/${editingUserId}`, { method: 'PUT', headers, credentials: 'include', body: JSON.stringify(newAccount) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || 'Could not update user');
            setMessage('User account updated.');
            setUserFormOpen(false);
            setEditingUserId(null);
            setNewAccount({ name: '', email: '', password: '' });
            await load();
        } catch (error) { setMessage(error.message); }
        finally { setLoading(false); }
    };

    const removeUser = async user => {
        if (!window.confirm(`Delete user account for ${user.name}?`)) return;
        const response = await fetch(`${API_BASE_URL}/roles/users/${user._id}`, { method: 'DELETE', headers, credentials: 'include' });
        const data = await response.json();
        if (!response.ok) return setMessage(data.message || 'Could not delete user');
        setMessage(data.message);
        await load();
    };

    return <div className="space-y-6 p-4 md:p-8">
        <div><h1 className="text-3xl font-black">Role Management</h1><p className="mt-1 text-muted-foreground">Manage access roles, admin-panel users, and role assignments.</p></div>
        {message && <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">{message}</p>}
        <div className="flex flex-wrap gap-2 border-b pb-3">
            {[['roles', 'Roles'], ['users', 'Users'], ['assignments', 'Assignments']].map(([key, label]) => <Button key={key} type="button" variant={activeTab === key ? 'default' : 'outline'} onClick={() => { setActiveTab(key); setRoleFormOpen(false); setUserFormOpen(false); }}>{label}</Button>)}
        </div>

        {activeTab === 'roles' && <div className="space-y-4">
            <div className="flex justify-end"><Button type="button" onClick={() => { setName(''); setPermissions(initialPermissions); setEditingRoleId(null); setRoleFormOpen(true); }}>Create Role</Button></div>
            <Card><CardHeader><CardTitle>Roles</CardTitle></CardHeader><CardContent className="space-y-2">{roles.length ? roles.map(role => <div key={role._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"><div><p className="font-semibold">{role.name}</p><p className="text-xs text-muted-foreground">{users.filter(user => user.customRole === role.name).length} assigned user(s)</p></div><div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => edit(role)}>Edit</Button><Button type="button" size="sm" variant="destructive" onClick={() => removeRole(role)}>Delete</Button></div></div>) : <p className="text-sm text-muted-foreground">No roles created yet.</p>}</CardContent></Card>
            {roleFormOpen && <form onSubmit={save}><Card><CardHeader><CardTitle>{editingRoleId ? 'Edit Role' : 'Create Role'}</CardTitle></CardHeader><CardContent className="space-y-5">
                <div><label className="mb-2 block text-sm font-semibold">Role name</label><Input required value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Attendance Supervisor" /></div>
                <section className="space-y-2"><h3 className="font-bold">Dashboard and biometrics</h3><div className="grid gap-2 sm:grid-cols-2">{checkbox('Access dashboard', permissions.dashboard.view, value => setPermission('dashboard', 'view', value))}{checkbox('Remove biometric data', permissions.biometrics.remove, value => setPermission('biometrics', 'remove', value))}</div></section>
                <section className="space-y-2"><h3 className="font-bold">Employee access</h3><div className="grid gap-2 sm:grid-cols-2">{checkbox('View employees', permissions.employees.view, value => setPermission('employees', 'view', value))}{checkbox('Create employees', permissions.employees.create, value => setPermission('employees', 'create', value))}{checkbox('Edit employees', permissions.employees.edit, value => setPermission('employees', 'edit', value))}{checkbox('Delete employees / Danger Zone', permissions.employees.delete, value => setPermission('employees', 'delete', value))}</div></section>
                <section className="space-y-2"><h3 className="font-bold">Payroll</h3><div className="grid gap-2 sm:grid-cols-2">{checkbox('View payroll', permissions.payroll.view, value => setPermission('payroll', 'view', value))}{checkbox('Manage payroll', permissions.payroll.edit, value => setPermission('payroll', 'edit', value))}</div></section>
                <section className="space-y-2"><h3 className="font-bold">Leaves & Rules</h3><div className="grid gap-2 sm:grid-cols-2">{checkbox('View Leaves & Rules', permissions.leaves.view, value => setPermission('leaves', 'view', value))}{checkbox('Approve leave requests', permissions.leaves.approve, value => setPermission('leaves', 'approve', value))}</div></section>
                <section className="space-y-2"><h3 className="font-bold">Attendance and custom attendance</h3><div className="grid gap-2 sm:grid-cols-2">{checkbox('View attendance', permissions.attendance.view, value => setPermission('attendance', 'view', value))}{checkbox('Add custom attendance', permissions.attendance.addCustomAttendance, value => setPermission('attendance', 'addCustomAttendance', value))}{permissions.attendance.addCustomAttendance && checkbox('Custom attendance for all employees', permissions.attendance.allUsers, value => setPermission('attendance', 'allUsers', value))}</div>
                    {permissions.attendance.addCustomAttendance && !permissions.attendance.allUsers && <div className="space-y-2"><p className="text-sm font-semibold">Employees allowed for custom attendance</p><div className="relative" ref={employeePickerRef}><Button type="button" variant="outline" className="w-full justify-between" onClick={() => setEmployeePickerOpen(open => !open)}><span>{permissions.attendance.userIds.length ? `${permissions.attendance.userIds.length} employee(s) selected` : 'Choose employees'}</span><span>{employeePickerOpen ? '▲' : '▼'}</span></Button>{employeePickerOpen && <div className="absolute z-20 mt-1 w-full rounded-xl border bg-white p-3 shadow-xl"><Input value={employeeSearch} onChange={event => setEmployeeSearch(event.target.value)} placeholder="Search employees by name or ID..." /><div className="mt-2 max-h-52 space-y-1 overflow-y-auto">{employees.filter(employee => `${employee.name} ${employee.employeeId || ''}`.toLowerCase().includes(employeeSearch.trim().toLowerCase())).map(employee => { const id = String(employee._id); return <label key={id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-slate-50"><input type="checkbox" checked={permissions.attendance.userIds.includes(id)} onChange={event => setPermission('attendance', 'userIds', event.target.checked ? [...permissions.attendance.userIds, id] : permissions.attendance.userIds.filter(selectedId => selectedId !== id))} />{employee.name}{employee.employeeId ? ` · ${employee.employeeId}` : ''}</label>; })}</div></div>}</div><div className="flex flex-wrap gap-2">{permissions.attendance.userIds.map(id => { const employee = employees.find(item => String(item._id) === String(id)); return <span key={id} className="group inline-flex items-center gap-1 rounded-full border bg-white py-1 pl-3 pr-1 text-sm">{employee?.name || 'Employee'}{employee?.employeeId ? ` · ${employee.employeeId}` : ''}<button type="button" title="Remove employee" aria-label={`Remove ${employee?.name || 'employee'}`} onClick={() => setPermission('attendance', 'userIds', permissions.attendance.userIds.filter(selectedId => String(selectedId) !== String(id)))} className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-rose-100 hover:text-rose-700"><X className="h-3 w-3" /></button></span>; })}</div></div>}
                </section>
                <div className="flex gap-2"><Button disabled={loading}>{loading ? 'Saving…' : 'Save Role'}</Button><Button type="button" variant="outline" onClick={() => setRoleFormOpen(false)}>Cancel</Button></div>
            </CardContent></Card></form>}
        </div>}

        {activeTab === 'users' && <div className="space-y-4">
            <div className="flex justify-end"><Button type="button" onClick={() => { setEditingUserId(null); setNewAccount({ name: '', email: '', password: '' }); setUserFormOpen(true); }}>Create User</Button></div>
            <Card><CardHeader><CardTitle>Admin users</CardTitle></CardHeader><CardContent className="space-y-2">{users.length ? users.map(user => <div key={user._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"><div><p className="font-semibold">{user.name}</p><p className="text-sm text-muted-foreground">{user.email} · {user.customRole === 'Unassigned' ? 'No role assigned' : user.customRole || 'No role assigned'}</p></div><div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => editUser(user)}>Edit</Button><Button type="button" size="sm" variant="destructive" onClick={() => removeUser(user)}>Delete</Button></div></div>) : <p className="text-sm text-muted-foreground">No users created yet.</p>}</CardContent></Card>
            {userFormOpen && <form onSubmit={editingUserId ? saveUser : createAccount}><Card><CardHeader><CardTitle>{editingUserId ? 'Edit User' : 'Create User'}</CardTitle></CardHeader><CardContent className="space-y-3"><Input required value={newAccount.name} onChange={event => setNewAccount(current => ({ ...current, name: event.target.value }))} placeholder="Full name" /><Input required type="email" value={newAccount.email} onChange={event => setNewAccount(current => ({ ...current, email: event.target.value }))} placeholder="Login email" /><Input required={!editingUserId} type="password" minLength={8} value={newAccount.password} onChange={event => setNewAccount(current => ({ ...current, password: event.target.value }))} placeholder={editingUserId ? 'New password (leave blank to keep current)' : 'Password (8+ characters)'} /><div className="flex gap-2"><Button disabled={loading}>{loading ? 'Saving…' : editingUserId ? 'Save User' : 'Create User'}</Button><Button type="button" variant="outline" onClick={() => setUserFormOpen(false)}>Cancel</Button></div></CardContent></Card></form>}
        </div>}

        {activeTab === 'assignments' && <Card><CardHeader><CardTitle>Assign Roles</CardTitle></CardHeader><CardContent className="space-y-4"><label className="block text-sm font-semibold">Select role<select className="mt-1 h-10 w-full rounded-md border bg-white px-3" value={assignmentRoleId} onChange={event => selectAssignmentRole(event.target.value)}><option value="">Choose a role</option>{roles.map(role => <option key={role._id} value={role._id}>{role.name}</option>)}</select></label>{assignmentRoleId && <><p className="text-sm text-muted-foreground">Check users who should have this role. Unchecked users will have their role access removed.</p><div className="grid gap-2 sm:grid-cols-2">{users.map(user => checkbox(`${user.name}${user.email ? ` · ${user.email}` : ''}`, assignmentUsers.includes(String(user._id)), value => setAssignmentUsers(current => value ? [...current, String(user._id)] : current.filter(id => id !== String(user._id)))) )}</div><Button type="button" disabled={loading} onClick={saveAssignments}>{loading ? 'Saving…' : 'Save Assignments'}</Button></>}</CardContent></Card>}
    </div>;
};

export default RoleManagement;
