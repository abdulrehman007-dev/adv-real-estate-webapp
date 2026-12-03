import React, { useState } from 'react';
import {
  Plus,
  Edit,
  Copy,
  Trash2,
  ShieldCheck,
  Users,
  X,
  Check
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import type {
  User,
  RoleDefinition,
  RbacModule,
  RbacAction,
  RolePermission,
  DataScope,
  DashboardAccessType
} from '../../types/index.ts';

interface AdminRbacManagerProps {
  usersList: User[];
  rolesList: Array<RoleDefinition & { assignedUsersCount?: number }>;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const ALL_MODULES: Array<{ id: RbacModule; label: string }> = [
  { id: 'properties', label: 'Property Management' },
  { id: 'agents', label: 'Agent Management' },
  { id: 'clients', label: 'Client Management' },
  { id: 'leads', label: 'Lead Management' },
  { id: 'crm', label: 'CRM & Appointments' },
  { id: 'hrm', label: 'HRM & Staff' },
  { id: 'finance', label: 'Finance & Accounting' },
  { id: 'reports', label: 'Reports & Exports' },
  { id: 'customizer', label: 'Website Builder' },
  { id: 'pages', label: 'Page Management' },
  { id: 'media', label: 'Media Library' },
  { id: 'blog', label: 'Blog Management' },
  { id: 'settings', label: 'Platform Settings' },
  { id: 'integrations', label: 'Integrations' },
  { id: 'users', label: 'User & Role Control' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'services', label: 'Trades & Services' }
];

const ALL_ACTIONS: RbacAction[] = [
  'create', 'read', 'update', 'delete', 'export', 'approve', 'publish', 'assign', 'manage'
];

export const AdminRbacManager: React.FC<AdminRbacManagerProps> = ({
  usersList,
  rolesList,
  onRefresh,
  onNotify
}) => {
  const { isSuperAdmin, hasPermission } = useAuth();
  const [subTab, setSubTab] = useState<'users' | 'roles'>('users');
  const [saving, setSaving] = useState(false);

  // User Modal
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    whatsappNumber: '',
    role: 'Sales Agent',
    customRoleId: '',
    department: 'Sales',
    designation: '',
    bio: '',
    isActive: true
  });

  // Role Modal
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);
  const [roleForm, setRoleForm] = useState<{
    name: string;
    description: string;
    isActive: boolean;
    dataScope: DataScope;
    dashboardAccess: DashboardAccessType;
    assignedPagesText: string;
    permissions: RolePermission[];
  }>({
    name: '',
    description: '',
    isActive: true,
    dataScope: 'all',
    dashboardAccess: 'admin',
    assignedPagesText: '/admin, /properties',
    permissions: []
  });

  const openCreateUser = () => {
    setEditingUser(null);
    setUserForm({
      name: '',
      email: '',
      password: '',
      phone: '',
      whatsappNumber: '',
      role: 'Sales Agent',
      customRoleId: '',
      department: 'Sales',
      designation: '',
      bio: '',
      isActive: true
    });
    setShowUserModal(true);
  };

  const openEditUser = (u: User) => {
    setEditingUser(u);
    setUserForm({
      name: u.name,
      email: u.email,
      password: '',
      phone: u.phone || '',
      whatsappNumber: u.whatsappNumber || '',
      role: u.role,
      customRoleId: u.customRoleId || '',
      department: u.department || 'General',
      designation: u.designation || '',
      bio: u.bio || '',
      isActive: u.isActive
    });
    setShowUserModal(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const matchedRole = rolesList.find(r => r.name === userForm.role);
      if (editingUser) {
        await api.updateUser(editingUser.id, {
          name: userForm.name,
          email: userForm.email,
          phone: userForm.phone,
          whatsappNumber: userForm.whatsappNumber,
          role: userForm.role,
          customRoleId: matchedRole?.id || userForm.customRoleId || undefined,
          department: userForm.department,
          designation: userForm.designation,
          bio: userForm.bio,
          isActive: userForm.isActive,
          newPassword: userForm.password || undefined
        });
        onNotify('success', 'User profile and role assignment updated.');
      } else {
        await api.createUser({
          ...userForm,
          customRoleId: matchedRole?.id || undefined
        });
        onNotify('success', 'New user account created.');
      }
      setShowUserModal(false);
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'User save failed');
    } finally {
      setSaving(false);
    }
  };

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleForm({
      name: '',
      description: '',
      isActive: true,
      dataScope: 'assigned',
      dashboardAccess: 'admin',
      assignedPagesText: '/admin, /properties',
      permissions: [{ module: 'properties', actions: ['read'] }]
    });
    setShowRoleModal(true);
  };

  const openEditRole = (r: RoleDefinition) => {
    setEditingRole(r);
    setRoleForm({
      name: r.name,
      description: r.description,
      isActive: r.isActive !== false,
      dataScope: r.dataScope || 'all',
      dashboardAccess: r.dashboardAccess || 'admin',
      assignedPagesText: (r.assignedPages || ['/admin']).join(', '),
      permissions: JSON.parse(JSON.stringify(r.permissions || []))
    });
    setShowRoleModal(true);
  };

  const hasMatrixAction = (mod: RbacModule, action: RbacAction): boolean => {
    const found = roleForm.permissions.find(p => p.module === mod);
    return !!found?.actions.includes(action);
  };

  const toggleMatrixAction = (mod: RbacModule, action: RbacAction) => {
    setRoleForm(prev => {
      const next = [...prev.permissions];
      const idx = next.findIndex(p => p.module === mod);
      if (idx === -1) {
        next.push({ module: mod, actions: [action] });
      } else {
        const actions = next[idx].actions.includes(action)
          ? next[idx].actions.filter(a => a !== action)
          : [...next[idx].actions, action];
        if (actions.length === 0) {
          next.splice(idx, 1);
        } else {
          next[idx] = { ...next[idx], actions };
        }
      }
      return { ...prev, permissions: next };
    });
  };

  const toggleModuleAllActions = (mod: RbacModule) => {
    setRoleForm(prev => {
      const next = [...prev.permissions];
      const idx = next.findIndex(p => p.module === mod);
      if (idx !== -1 && next[idx].actions.length === ALL_ACTIONS.length) {
        next.splice(idx, 1);
      } else if (idx !== -1) {
        next[idx] = { module: mod, actions: [...ALL_ACTIONS] };
      } else {
        next.push({ module: mod, actions: [...ALL_ACTIONS] });
      }
      return { ...prev, permissions: next };
    });
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: roleForm.name,
        description: roleForm.description,
        isActive: roleForm.isActive,
        dataScope: roleForm.dataScope,
        dashboardAccess: roleForm.dashboardAccess,
        assignedPages: roleForm.assignedPagesText.split(',').map(s => s.trim()).filter(Boolean),
        permissions: roleForm.permissions
      };
      if (editingRole) {
        await api.updateRole(editingRole.id, payload);
        onNotify('success', `Role '${roleForm.name}' updated.`);
      } else {
        await api.createRole(payload);
        onNotify('success', `Custom role '${roleForm.name}' created.`);
      }
      setShowRoleModal(false);
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Role save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Dynamic Users, Roles & Permissions (RBAC)</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Create unlimited custom roles, assign 18-module × 9-action permissions, configure data scope, and manage user accounts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isSuperAdmin && (
            <button
              onClick={openCreateRole}
              className="inline-flex items-center gap-1.5 border border-amber-500/50 text-amber-700 dark:text-amber-300 hover:bg-amber-600/20 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>+ Create Custom Role</span>
            </button>
          )}
          {hasPermission('users', 'create') && (
            <button
              onClick={openCreateUser}
              className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2 rounded-lg text-xs uppercase tracking-wider cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Add User</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex gap-2 bg-white dark:bg-stone-950 p-2 rounded-xl border border-stone-200 dark:border-stone-800 text-xs">
        <button
          onClick={() => setSubTab('users')}
          className={`px-4 py-2 rounded-lg font-semibold cursor-pointer ${subTab === 'users' ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'}`}
        >
          Users Directory ({usersList.length})
        </button>
        <button
          onClick={() => setSubTab('roles')}
          className={`px-4 py-2 rounded-lg font-semibold cursor-pointer ${subTab === 'roles' ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'}`}
        >
          Roles & Permission Matrix ({rolesList.length})
        </button>
      </div>

      {/* Users Table */}
      {subTab === 'users' && (
        <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-x-auto text-xs">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead className="bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
              <tr>
                <th className="p-3.5">Name & Contact</th>
                <th className="p-3.5">Email</th>
                <th className="p-3.5">Assigned Role</th>
                <th className="p-3.5">Department</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
              {usersList.map(u => (
                <tr key={u.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/60">
                  <td className="p-3.5">
                    <span className="font-bold text-stone-900 dark:text-white block">{u.name}</span>
                    <span className="text-[10px] text-stone-600 dark:text-stone-400">{u.designation || u.phone || '—'}</span>
                  </td>
                  <td className="p-3.5 text-stone-700 dark:text-stone-300 font-mono">{u.email}</td>
                  <td className="p-3.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      u.role === 'Super Admin' ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-800' : 'bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-200'
                    }`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="p-3.5 text-stone-600 dark:text-stone-400">{u.department || 'General'}</td>
                  <td className="p-3.5">
                    <span className={`text-[10px] font-bold ${u.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {u.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {hasPermission('users', 'update') && (
                        <>
                          <button onClick={() => openEditUser(u)} className="text-amber-600 dark:text-amber-400 hover:underline cursor-pointer">
                            Edit
                          </button>
                          <button
                            onClick={async () => {
                              try {
                                await api.updateUser(u.id, { isActive: !u.isActive });
                                onNotify('success', `User ${u.isActive ? 'deactivated' : 'activated'}.`);
                                await onRefresh();
                              } catch (err: any) {
                                onNotify('error', err.message);
                              }
                            }}
                            className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Roles Cards */}
      {subTab === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {rolesList.map(r => (
            <div key={r.id} className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-base font-bold text-amber-600 dark:text-amber-400">{r.name}</h3>
                    <span className="text-[10px] text-stone-600 dark:text-stone-400">
                      Scope: <strong className="text-stone-800 dark:text-stone-200">{r.dataScope || 'all'}</strong> • Dashboard: <strong className="text-stone-800 dark:text-stone-200">{r.dashboardAccess || 'admin'}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {r.isSystem && <span className="text-[9px] bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 px-1.5 py-0.5 rounded">System</span>}
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${r.isActive !== false ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400' : 'bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400'}`}>
                      {r.isActive !== false ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">{r.description}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {r.permissions.map(p => (
                    <span key={p.module} className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 text-[10px] px-2 py-0.5 rounded capitalize">
                      {p.module} ({p.actions.length})
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between">
                <span className="text-[11px] text-stone-600 dark:text-stone-400">
                  <Users className="w-3 h-3 inline mr-1" />
                  {r.assignedUsersCount ?? 0} user(s)
                </span>
                {isSuperAdmin && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEditRole(r)}
                      className="px-2.5 py-1 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-amber-700 dark:text-amber-300 rounded text-[11px] font-semibold cursor-pointer"
                    >
                      Configure
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          await api.cloneRole(r.id);
                          onNotify('success', `Cloned '${r.name}'.`);
                          await onRefresh();
                        } catch (err: any) {
                          onNotify('error', err.message);
                        }
                      }}
                      className="p-1.5 hover:bg-stone-200 dark:hover:bg-stone-800 rounded text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                      title="Clone Role"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {!r.isSystem && (
                      <button
                        onClick={async () => {
                          try {
                            await api.deleteRole(r.id);
                            onNotify('success', `Deleted role '${r.name}'.`);
                            await onRefresh();
                          } catch (err: any) {
                            onNotify('error', err.message);
                          }
                        }}
                        className="p-1.5 hover:bg-red-100 dark:hover:bg-red-950 rounded text-red-600 dark:text-red-400 cursor-pointer"
                        title="Delete Role"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* User Create/Edit Modal */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-lg p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-serif text-lg font-bold text-amber-600 dark:text-amber-400">{editingUser ? 'Edit User Account' : 'Create User Account'}</h3>
              <button onClick={() => setShowUserModal(false)} className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSaveUser} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder="Full Name *" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                <input required type="email" placeholder="Email *" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                <input placeholder="Phone" value={userForm.phone} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                <input placeholder="WhatsApp Number" value={userForm.whatsappNumber} onChange={(e) => setUserForm({ ...userForm, whatsappNumber: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Role</label>
                  <select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                    {rolesList.map(r => <option key={r.id} value={r.name}>{r.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Department</label>
                  <input value={userForm.department} onChange={(e) => setUserForm({ ...userForm, department: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input placeholder="Designation / Title" value={userForm.designation} onChange={(e) => setUserForm({ ...userForm, designation: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                <input type="password" required={!editingUser} minLength={8} placeholder={editingUser ? 'New Password (optional)' : 'Password (min 8 chars) *'} value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              </div>
              <textarea rows={2} placeholder="Advisor Bio (shown on public advisor profile if agent)" value={userForm.bio} onChange={(e) => setUserForm({ ...userForm, bio: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white resize-none" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowUserModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                  {saving ? 'Saving...' : editingUser ? 'Update User' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Role Permissions Matrix Modal */}
      {showRoleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-5xl my-8 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900">
              <h3 className="font-serif text-lg font-bold text-amber-600 dark:text-amber-400">
                {editingRole ? `Configure Role: ${editingRole.name}` : 'Create Custom Dynamic Role'}
              </h3>
              <button onClick={() => setShowRoleModal(false)} className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleSaveRole} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Role Name *</label>
                  <input
                    required
                    disabled={!!editingRole?.isSystem}
                    value={roleForm.name}
                    onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                    placeholder="e.g. Regional Acquisitions Director"
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Data Access Scope</label>
                  <select
                    disabled={editingRole?.id === 'role-super-admin'}
                    value={roleForm.dataScope}
                    onChange={(e) => setRoleForm({ ...roleForm, dataScope: e.target.value as DataScope })}
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  >
                    <option value="all">All Records</option>
                    <option value="department">Department Records</option>
                    <option value="assigned">Assigned Records Only</option>
                    <option value="own">Own Records Only</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Dashboard Access</label>
                  <select
                    disabled={editingRole?.id === 'role-super-admin'}
                    value={roleForm.dashboardAccess}
                    onChange={(e) => setRoleForm({ ...roleForm, dashboardAccess: e.target.value as DashboardAccessType })}
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  >
                    <option value="superadmin">Superadmin Dashboard (/admin)</option>
                    <option value="admin">Admin Dashboard (/admin)</option>
                    <option value="agent">Agent Workspace (/agent)</option>
                    <option value="employee">Employee Portal (/employee)</option>
                    <option value="client">Client Portal (/client)</option>
                    <option value="public">Public Site Only</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  value={roleForm.description}
                  onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                  placeholder="Role description & responsibilities..."
                  className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                />
                <input
                  value={roleForm.assignedPagesText}
                  onChange={(e) => setRoleForm({ ...roleForm, assignedPagesText: e.target.value })}
                  placeholder="Assigned Pages (comma-separated, e.g. /admin, /properties)"
                  className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white font-mono"
                />
              </div>

              {/* 18 Modules x 9 Actions Permission Matrix */}
              <div className="border border-stone-200 dark:border-stone-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead className="bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] border-b border-stone-200 dark:border-stone-800">
                    <tr>
                      <th className="p-2.5">Module</th>
                      {ALL_ACTIONS.map(a => (
                        <th key={a} className="p-2 text-center">{a}</th>
                      ))}
                      <th className="p-2 text-center">All</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                    {ALL_MODULES.map(mod => (
                      <tr key={mod.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/50">
                        <td className="p-2.5 font-semibold text-stone-800 dark:text-stone-200">{mod.label}</td>
                        {ALL_ACTIONS.map(action => (
                          <td key={action} className="p-2 text-center">
                            <input
                              type="checkbox"
                              disabled={editingRole?.id === 'role-super-admin'}
                              checked={hasMatrixAction(mod.id, action)}
                              onChange={() => toggleMatrixAction(mod.id, action)}
                              className="w-4 h-4 accent-amber-500 cursor-pointer"
                            />
                          </td>
                        ))}
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            disabled={editingRole?.id === 'role-super-admin'}
                            onClick={() => toggleModuleAllActions(mod.id)}
                            className="text-[10px] text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                          >
                            Toggle
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowRoleModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving || editingRole?.id === 'role-super-admin'} className="px-6 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg uppercase cursor-pointer disabled:opacity-50">
                  {saving ? 'Saving...' : editingRole ? 'Save Role Permissions' : 'Create Custom Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
