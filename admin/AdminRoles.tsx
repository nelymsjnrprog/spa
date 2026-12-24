import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Navbar, Container, Card, Modal } from '../ui/Layout';
import { userService } from '../services/userService';
import { adminService } from '../services/adminService';
import { UserProfile, AdminPermission } from '../core/types';
import { useAuth } from '../auth/AuthProvider';
import { institutionService, Institution } from '../services/institutionService';

const AdminRoles: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
   const { profile } = useAuth();
   const [users, setUsers] = useState<UserProfile[]>([]);
   const [institutions, setInstitutions] = useState<Institution[]>([]);
   const [loading, setLoading] = useState(true);
   const [editingUser, setEditingUser] = useState<string | null>(null);
   const [editPermission, setEditPermission] = useState<AdminPermission>('institution_admin');
   const [editInstitutions, setEditInstitutions] = useState<string[]>([]);
   const [saving, setSaving] = useState(false);

   // Confirmation Modal State
   const [confirmModal, setConfirmModal] = useState<{
      title: string;
      message: string;
      onConfirm: () => void;
      variant?: 'danger' | 'info';
      confirmText?: string;
   } | null>(null);

   const [modalTab, setModalTab] = useState<'create' | 'promote'>('create');

   // Promote student modal state
   const [showPromoteModal, setShowPromoteModal] = useState(false);
   const [students, setStudents] = useState<UserProfile[]>([]);
   const [promoteSearch, setPromoteSearch] = useState('');
   const [promotePermission, setPromotePermission] = useState<AdminPermission>('institution_admin');
   const [promoteInstitutions, setPromoteInstitutions] = useState<string[]>([]);

   // Create admin form state
   const [createName, setCreateName] = useState('');
   const [createEmail, setCreateEmail] = useState('');
   const [createPassword, setCreatePassword] = useState('');
   const [createPermission, setCreatePermission] = useState<AdminPermission>('institution_admin');
   const [createInstitutions, setCreateInstitutions] = useState<string[]>([]);
   const [createError, setCreateError] = useState('');
   const [createSuccess, setCreateSuccess] = useState('');
   const [showCreatePassword, setShowCreatePassword] = useState(false);

   const effectivePerm = adminService.getEffectivePermission(profile);
   const isSuperAdmin = effectivePerm === 'super_admin';
   const PageWrapper = embedded ? React.Fragment : Container;

   useEffect(() => {
      const unsubUsers = userService.subscribeToUsers((data) => {
         setUsers(data);
         setStudents(data.filter(u => u.role === 'student'));
         setLoading(false);
      });
      const unsubInst = institutionService.subscribeToInstitutions(setInstitutions);
      return () => {
         unsubUsers();
         unsubInst();
      };
   }, []);

   const admins = users.filter(u => u.role === 'admin');

   const handleEditClick = (user: UserProfile) => {
      setEditingUser(user.uid);
      setEditPermission(user.adminPermission || 'super_admin');
      setEditInstitutions(user.assignedInstitutions || []);
   };

   const handleSave = async (uid: string) => {
      setSaving(true);
      try {
         await adminService.setAdminPermissions(uid, editPermission, editInstitutions);
         const targetUser = users.find(u => u.uid === uid);
         await adminService.logAction(
            profile!.uid,
            profile!.displayName,
            'Updated Admin Permissions',
            `Set ${targetUser?.displayName || uid} to ${editPermission}, institutions: ${editInstitutions.join(', ') || 'none'}`
         );
         setEditingUser(null);
      } catch (err) {
         alert("Failed to update permissions.");
      }
      setSaving(false);
   };

   const handleRemove = async (user: UserProfile) => {
      if (adminService.isSystemOwner(user.email)) {
         alert("Cannot remove the system owner.");
         return;
      }
      
      setConfirmModal({
         title: "Demote Admin",
         message: `Are you sure you want to remove administrative access for ${user.displayName}? They will be demoted to a regular student role immediately.`,
         variant: 'danger',
         confirmText: "Confirm Demotion",
         onConfirm: async () => {
            try {
               setConfirmModal(null);
               await adminService.demoteToStudent(user.uid);
               await adminService.logAction(
                  profile!.uid,
                  profile!.displayName,
                  'DEMOTE_ADMIN',
                  `Demoted ${user.displayName} from admin to student role`
               );
            } catch (err) {
               alert("Failed to remove admin.");
            }
         }
      });
   };

   const toggleInstitution = (name: string, current: string[], setter: (v: string[]) => void) => {
      if (current.includes(name)) {
         setter(current.filter(l => l !== name));
      } else {
         setter([...current, name]);
      }
   };

   const handlePromoteStudent = async (student: UserProfile) => {
      setSaving(true);
      try {
         await adminService.promoteToAdmin(student.uid, promotePermission, promoteInstitutions);
         await adminService.logAction(
            profile!.uid,
            profile!.displayName,
            'Promoted to Admin',
            `Promoted ${student.displayName} to ${promotePermission}, institutions: ${promoteInstitutions.join(', ') || 'none'}`
         );
         setShowPromoteModal(false);
         setPromoteSearch('');
         setPromoteInstitutions([]);
      } catch (err) {
         alert("Failed to promote student.");
      }
      setSaving(false);
   };

   const handleCreateAdmin = async (e: React.FormEvent) => {
      e.preventDefault();
      setCreateError('');
      setCreateSuccess('');
      if (!createName.trim() || !createEmail.trim() || !createPassword.trim()) {
         setCreateError('Please fill in all fields.');
         return;
      }
      if (createPassword.length < 6) {
         setCreateError('Password must be at least 6 characters.');
         return;
      }

      setSaving(true);
      try {
         await adminService.createAdminAccount(
            createEmail.trim(),
            createPassword,
            createName.trim(),
            createPermission,
            createInstitutions
         );
         await adminService.logAction(
            profile!.uid,
            profile!.displayName,
            'CREATE_ADMIN',
            `Created admin account: ${createName.trim()} (${createEmail.trim()}) as ${createPermission}`
         );
         setCreateSuccess(`Admin account created successfully for ${createEmail.trim()}`);
         setCreateName('');
         setCreateEmail('');
         setCreatePassword('');
         setCreateInstitutions([]);
      } catch (err: any) {
         setCreateError(err.message || 'Failed to create admin account.');
      } finally {
         setSaving(false);
      }
   };

   const resetModalState = () => {
      setShowPromoteModal(false);
      setCreateError('');
      setCreateSuccess('');
      setCreateName('');
      setCreateEmail('');
      setCreatePassword('');
      setCreateInstitutions([]);
      setPromoteSearch('');
      setPromoteInstitutions([]);
   };

   const filteredStudents = students.filter(s =>
      s.displayName?.toLowerCase().includes(promoteSearch.toLowerCase()) ||
      s.email?.toLowerCase().includes(promoteSearch.toLowerCase())
   );

   if (!isSuperAdmin) {
      return (
         <div className={embedded ? '' : 'min-h-screen bg-slate-50'}>
            {!embedded && <Navbar />}
            <PageWrapper>
               <div className="flex flex-col items-center justify-center py-16">
                  <i className="fas fa-shield-halved text-6xl text-slate-200 mb-6"></i>
                  <h1 className="text-2xl font-bold text-black mb-2">Access Restricted</h1>
                  <p className="text-black">Only Super Admins can manage admin roles and permissions.</p>
                  {!embedded && (
                     <Link to="/admin/settings" className="mt-6 text-primary-600 font-bold hover:underline">
                        <i className="fas fa-arrow-left mr-2"></i>Back to Settings
                     </Link>
                  )}
               </div>
            </PageWrapper>
         </div>
      );
   }

   return (
      <div className={embedded ? '' : 'min-h-screen bg-slate-50'}>
         {!embedded && <Navbar />}
         <PageWrapper>
            <div className="flex flex-col sm:flex-row justify-between items-center mb-5 gap-3">
               <div>
                  {!embedded && (
                     <Link to="/admin/settings" className="text-primary-600 text-sm font-bold flex items-center mb-2 hover:translate-x-[-4px] transition-transform w-fit">
                        <i className="fas fa-arrow-left mr-2"></i> Back to Settings
                     </Link>
                  )}
                  <h1 className="text-xl font-bold text-black tracking-tight">Admin Roles</h1>
               </div>
               <button
                  onClick={() => setShowPromoteModal(true)}
                  className="w-full sm:w-auto bg-primary-600 text-white px-4 py-2.5 rounded-lg font-bold hover:bg-primary-700 transition-all text-sm"
               >
                  <i className="fas fa-user-plus mr-2"></i>Add Admin
               </button>
            </div>

            {loading ? (
               <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading admins...</div>
            ) : (
               <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
                  <div className="border-b border-slate-300 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500">
                     {admins.length} admin{admins.length !== 1 ? 's' : ''}
                  </div>
                  <table className="w-full min-w-[1050px] border-collapse text-left text-xs">
                     <thead>
                        <tr className="bg-slate-100 text-slate-700">
                           {['Administrator', 'Email', 'Status', 'Permission', 'Assigned institutions', 'Actions'].map((heading) => (
                              <th key={heading} scope="col" className="border border-slate-300 px-3 py-3 text-[10px] font-black uppercase tracking-wide">
                                 {heading}
                              </th>
                           ))}
                        </tr>
                     </thead>
                     <tbody>
                     {admins.map(admin => {
                        const isOwner = adminService.isSystemOwner(admin.email);
                        const perm = adminService.getEffectivePermission(admin);
                        const isEditing = editingUser === admin.uid;
                        const isOnline = !!admin.lastActiveAt && (Date.now() - admin.lastActiveAt) < 120000;

                        return (
                           <tr key={admin.uid} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50">
                              <td className="border border-slate-200 px-3 py-2.5 font-semibold text-slate-900">
                                 <span>{admin.displayName || 'Unnamed'}</span>
                                 {isOwner && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800">Owner</span>}
                              </td>
                              <td className="border border-slate-200 px-3 py-2.5">{admin.email}</td>
                              <td className="border border-slate-200 px-3 py-2.5">
                                 <span className={`inline-flex items-center gap-1.5 ${isOnline ? 'text-emerald-700' : 'text-slate-500'}`}>
                                    <span className={`h-2 w-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                                    {isOnline ? 'Online' : 'Offline'}
                                 </span>
                              </td>
                              <td className="border border-slate-200 px-3 py-2.5">
                                 {isEditing ? (
                                    <select
                                       value={editPermission}
                                       onChange={(e) => setEditPermission(e.target.value as AdminPermission)}
                                       aria-label={`Permission for ${admin.displayName}`}
                                       className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold"
                                    >
                                       <option value="super_admin">Super Admin</option>
                                       <option value="institution_admin">Admin</option>
                                       <option value="viewer">Viewer</option>
                                    </select>
                                 ) : (
                                    <span className="capitalize">{perm === 'institution_admin' ? 'Admin' : perm.replace('_', ' ')}</span>
                                 )}
                              </td>
                              <td className="border border-slate-200 px-3 py-2.5">
                                 {isEditing && editPermission === 'institution_admin' ? (
                                    institutions.length > 0 ? (
                                       <div className="flex flex-wrap gap-1.5">
                                          {institutions.map((inst) => (
                                             <button
                                                key={inst.id}
                                                type="button"
                                                onClick={() => toggleInstitution(inst.name, editInstitutions, setEditInstitutions)}
                                                className={`rounded border px-2 py-1 text-[10px] transition ${
                                                   editInstitutions.includes(inst.name)
                                                      ? 'border-primary-600 bg-primary-600 text-white'
                                                      : 'border-slate-300 bg-white text-slate-600 hover:border-primary-400'
                                                }`}
                                             >
                                                {inst.name}
                                             </button>
                                          ))}
                                       </div>
                                    ) : (
                                       <span>No institutions</span>
                                    )
                                 ) : perm === 'super_admin' ? (
                                    'All institutions'
                                 ) : (admin.assignedInstitutions || []).join(', ') || 'None assigned'}
                              </td>
                              <td className="border border-slate-200 px-3 py-2.5">
                                 {isEditing ? (
                                    <div className="flex items-center gap-2">
                                       <button
                                          onClick={() => handleSave(admin.uid)}
                                          disabled={saving}
                                          className="rounded-md bg-primary-600 px-3 py-1.5 font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
                                       >
                                          {saving ? <i className="fas fa-circle-notch animate-spin"></i> : 'Save'}
                                       </button>
                                       <button
                                          onClick={() => setEditingUser(null)}
                                          className="rounded-md border border-slate-300 px-3 py-1.5 font-semibold text-slate-600 hover:bg-white"
                                       >
                                          Cancel
                                       </button>
                                    </div>
                                 ) : isOwner ? (
                                    <span className="text-slate-400">—</span>
                                 ) : (
                                    <div className="flex items-center gap-3">
                                       <button onClick={() => handleEditClick(admin)} className="font-semibold text-primary-700 hover:underline">Edit</button>
                                       <button onClick={() => handleRemove(admin)} className="font-semibold text-red-600 hover:underline">Remove</button>
                                    </div>
                                 )}
                              </td>
                           </tr>
                        );
                     })}
                     {admins.length === 0 && (
                        <tr>
                           <td colSpan={6} className="border border-slate-200 px-4 py-12 text-center text-slate-500">No admin accounts found.</td>
                        </tr>
                     )}
                     </tbody>
                  </table>
               </div>
            )}

            {/* Add Admin Modal */}
            {showPromoteModal && (
               <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in">
                  <Card className="max-w-lg w-full p-6 sm:p-8 relative border-none shadow-2xl animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
                     <button
                        onClick={resetModalState}
                        className="absolute top-4 right-4 text-black hover:text-black transition"
                        title="Close modal"
                     >
                        <i className="fas fa-times text-xl"></i>
                     </button>

                     <h2 className="text-xl font-black text-black mb-1">Add New Admin</h2>
                     <p className="text-sm text-black mb-4">Create a new admin account or promote an existing student.</p>

                     {/* Tab Switcher */}
                     <div className="flex bg-slate-100 rounded-xl p-1 mb-6">
                        <button
                           onClick={() => setModalTab('create')}
                           className={`flex-1 py-2.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${
                              modalTab === 'create' ? 'bg-white text-black shadow-sm' : 'text-black hover:text-black'
                           }`}
                        >
                           <i className="fas fa-user-plus mr-1.5"></i>Create New
                        </button>
                        <button
                           onClick={() => setModalTab('promote')}
                           className={`flex-1 py-2.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${
                              modalTab === 'promote' ? 'bg-white text-black shadow-sm' : 'text-black hover:text-black'
                           }`}
                        >
                           <i className="fas fa-arrow-up mr-1.5"></i>Promote Student
                        </button>
                     </div>

                     {/* ===== CREATE NEW TAB ===== */}
                     {modalTab === 'create' && (
                        <form onSubmit={handleCreateAdmin} className="space-y-4">
                           {createError && (
                              <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded-r-lg">
                                 <p className="text-red-700 text-xs font-bold">{createError}</p>
                              </div>
                           )}
                           {createSuccess && (
                              <div className="bg-green-50 border-l-4 border-green-500 p-3 rounded-r-lg">
                                 <p className="text-green-700 text-xs font-bold">{createSuccess}</p>
                              </div>
                           )}
                           <div>
                              <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-1.5">Full Name</label>
                              <input type="text" value={createName} onChange={e => setCreateName(e.target.value)} placeholder="Admin Name" required className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium focus:ring-2 focus:ring-primary-500 outline-none" />
                           </div>
                           <div>
                              <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-1.5">Email Address</label>
                              <input type="email" value={createEmail} onChange={e => setCreateEmail(e.target.value)} placeholder="admin@example.com" required className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium focus:ring-2 focus:ring-primary-500 outline-none" />
                           </div>
                           <div>
                              <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-1.5">Password</label>
                              <div className="relative">
                                 <input 
                                    type={showCreatePassword ? "text" : "password"} 
                                    value={createPassword} 
                                    onChange={e => setCreatePassword(e.target.value)} 
                                    placeholder="Min 6 characters" 
                                    required 
                                    className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium focus:ring-2 focus:ring-primary-500 outline-none tracking-widest" 
                                 />
                                 <button
                                    type="button"
                                    onClick={() => setShowCreatePassword(!showCreatePassword)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-black hover:text-black transition"
                                 >
                                    <i className={`fas ${showCreatePassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                                 </button>
                              </div>
                           </div>
                           <div>
                              <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-1.5">Permission Level</label>
                              <select value={createPermission} onChange={e => setCreatePermission(e.target.value as AdminPermission)} title="Permission" className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold focus:ring-2 focus:ring-primary-500 outline-none">
                                 <option value="super_admin">Super Admin — Full Access</option>
                                 <option value="institution_admin">Admin — Assigned Institutions Only</option>
                                 <option value="viewer">Viewer — Read Only</option>
                              </select>
                           </div>
                           {createPermission === 'institution_admin' && (
                              <div>
                                 <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-1.5">Assign Institutions</label>
                                 <div className="flex flex-wrap gap-2">
                                    {institutions.map(inst => (
                                       <button key={inst.id} type="button" onClick={() => toggleInstitution(inst.name, createInstitutions, setCreateInstitutions)} className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border-2 transition uppercase ${createInstitutions.includes(inst.name) ? 'bg-primary-600 border-primary-600 text-white' : 'bg-white border-slate-200 text-black hover:border-primary-200'}`}>
                                          {inst.name}
                                       </button>
                                    ))}
                                 </div>
                                 {institutions.length === 0 && <p className="text-xs text-red-400 italic mt-1">No institutions configured yet.</p>}
                              </div>
                           )}
                           <button type="submit" disabled={saving} className="w-full bg-primary-600 text-white py-3.5 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary-700 transition disabled:opacity-50 shadow-lg mt-2">
                              {saving ? <i className="fas fa-circle-notch animate-spin"></i> : 'Create Admin Account'}
                           </button>
                        </form>
                     )}

                     {/* ===== PROMOTE STUDENT TAB ===== */}
                     {modalTab === 'promote' && (
                        <div className="space-y-4">
                           <div>
                              <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-1.5">Permission Level</label>
                              <select value={promotePermission} onChange={(e) => setPromotePermission(e.target.value as AdminPermission)} title="Select Permission" className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold focus:ring-2 focus:ring-primary-500 outline-none">
                                 <option value="super_admin">Super Admin — Full Access</option>
                                 <option value="institution_admin">Admin — Assigned Institutions Only</option>
                                 <option value="viewer">Viewer — Read Only</option>
                              </select>
                           </div>
                           {promotePermission === 'institution_admin' && (
                              <div>
                                 <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-1.5">Assign Institutions</label>
                                 <div className="flex flex-wrap gap-2">
                                    {institutions.map(inst => (
                                       <button key={inst.id} type="button" onClick={() => toggleInstitution(inst.name, promoteInstitutions, setPromoteInstitutions)} className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border-2 transition uppercase ${promoteInstitutions.includes(inst.name) ? 'bg-primary-600 border-primary-600 text-white' : 'bg-white border-slate-200 text-black hover:border-primary-200'}`}>
                                          {inst.name}
                                       </button>
                                    ))}
                                 </div>
                              </div>
                           )}
                           <div>
                              <label className="block text-[10px] font-black text-black uppercase tracking-widest mb-1.5">Search Student</label>
                              <div className="relative">
                                 <i className="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-black text-xs"></i>
                                 <input type="text" value={promoteSearch} onChange={(e) => setPromoteSearch(e.target.value)} placeholder="Search by name or email..." className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:ring-2 focus:ring-primary-500 outline-none" />
                              </div>
                           </div>
                           <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-100 divide-y divide-slate-50">
                              {filteredStudents.length === 0 ? (
                                 <div className="p-8 text-center text-black text-sm italic">No students found.</div>
                              ) : (
                                 filteredStudents.slice(0, 20).map(student => (
                                    <div key={student.uid} className="p-3 flex items-center justify-between hover:bg-slate-50 transition group">
                                       <div className="flex items-center space-x-3">
                                          <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-xs font-bold text-black">{student.displayName?.charAt(0) || '?'}</div>
                                          <div>
                                             <p className="text-sm font-bold text-black">{student.displayName}</p>
                                             <p className="text-[10px] text-black">{student.email}</p>
                                          </div>
                                       </div>
                                       <button onClick={() => handlePromoteStudent(student)} disabled={saving} className="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-primary-700 transition disabled:opacity-50 shadow-sm">Promote</button>
                                    </div>
                                 ))
                              )}
                           </div>
                        </div>
                     )}
                  </Card>
               </div>
            )}
         </PageWrapper>

         <Modal
            isOpen={!!confirmModal}
            onClose={() => setConfirmModal(null)}
            title={confirmModal?.title || 'Confirm Action'}
            variant={confirmModal?.variant || 'info'}
            footer={
               <>
                  <button 
                     onClick={() => setConfirmModal(null)}
                     className="flex-1 py-4 bg-slate-100 text-black rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-200 transition-all"
                  >
                     Cancel
                  </button>
                  <button 
                     onClick={confirmModal?.onConfirm}
                     className={`flex-1 py-4 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-xl ${confirmModal?.variant === 'danger' ? 'bg-red-600 hover:bg-red-700 shadow-red-200' : 'bg-primary-600 hover:bg-primary-700 shadow-primary-200'}`}
                  >
                     {confirmModal?.confirmText || 'Confirm'}
                  </button>
               </>
            }
         >
            {confirmModal?.message}
         </Modal>
      </div>
   );
};

export default AdminRoles;
