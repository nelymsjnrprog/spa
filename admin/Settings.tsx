import React, { useEffect, useState } from 'react';
import { Navbar, Container, Card, Modal } from '../ui/Layout';
import { institutionService, Institution } from '../services/institutionService';
import { useAuth } from '../auth/AuthProvider';
import { adminService } from '../services/adminService';
import StudentDirectory from './StudentDirectory';
import StudentEnrollment from './StudentEnrollment';
import AdminRoles from './AdminRoles';
import MembershipPricing from './MembershipPricing';
import LevelManagement from './LevelManagement';

type SettingsSection = 'institutions' | 'students' | 'enrollment' | 'roles' | 'membership';

const Settings: React.FC = () => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [institutions, setInstitutions] = useState<Institution[]>([]);
    const [newInstitutionName, setNewInstitutionName] = useState('');
    const [activeSection, setActiveSection] = useState<SettingsSection>('institutions');
    const [visitedSections, setVisitedSections] = useState<Set<SettingsSection>>(() => new Set(['institutions']));
    const [managedInstitution, setManagedInstitution] = useState<string | null>(null);
    const [managedLevel, setManagedLevel] = useState<string>();

    // Confirmation Modal State
    const [confirmModal, setConfirmModal] = useState<{
        title: string;
        message: string;
        onConfirm: () => void;
        variant?: 'danger' | 'info';
        confirmText?: string;
    } | null>(null);

    const { profile } = useAuth();
    const isSuperAdmin = adminService.getEffectivePermission(profile) === 'super_admin';
    const sections: { id: SettingsSection; label: string; icon: string }[] = [
        { id: 'institutions', label: 'Institutions & levels', icon: 'fa-building-columns' },
        ...(isSuperAdmin ? [
            { id: 'students' as const, label: 'Student directory', icon: 'fa-users' },
            { id: 'enrollment' as const, label: 'Student enrollment', icon: 'fa-user-plus' },
            { id: 'roles' as const, label: 'Admin roles', icon: 'fa-user-shield' },
            { id: 'membership' as const, label: 'Membership & pricing', icon: 'fa-credit-card' },
        ] : []),
    ];
    const manageableInstitutions = institutions.filter((inst) =>
        adminService.canManageInstitution(profile, inst.name)
    );

    useEffect(() => {
        setLoading(true);
        const unsubscribeInsts = institutionService.subscribeToInstitutions((data) => {
            setInstitutions(data);
            setLoading(false);
        });
        return () => unsubscribeInsts();
    }, []);

    const handleAddInstitution = async () => {
        if (!newInstitutionName.trim()) return;
        setSaving(true);
        try {
            await institutionService.addInstitution(newInstitutionName);
            setNewInstitutionName('');
        } catch (err) {
            console.error("Add institution error:", err);
            alert('Failed to add institution.');
        }
        setSaving(false);
    };

    const handleDeleteInstitution = async (id: string, name: string) => {
        setConfirmModal({
            title: "Delete Institution",
            message: `Are you sure you want to PERMANENTLY remove "${name}" from the system? This will affect all modules and students associated with this institution.`,
            variant: 'danger',
            confirmText: "Delete Institution",
            onConfirm: async () => {
                setConfirmModal(null);
                setDeleting(id);
                try {
                    await institutionService.deleteInstitution(id);
                    await adminService.logAction(
                        profile!.uid,
                        profile!.displayName,
                        'DELETE_INSTITUTION',
                        `Permanently deleted institution: "${name}"`
                    );
                } catch (err) {
                    console.error("Delete institution error:", err);
                    alert('Failed to delete.');
                }
                setDeleting(null);
            }
        });
    };

    return (
        <div className="min-h-screen bg-slate-50">
            <Navbar />
            <Container>
                <nav role="tablist" aria-label="Settings sections" className="mb-6 overflow-x-auto border-b border-slate-200">
                    <div className="flex min-w-max gap-1">
                        {sections.map((section) => (
                            <button
                                key={section.id}
                                id={`settings-tab-${section.id}`}
                                type="button"
                                role="tab"
                                aria-selected={activeSection === section.id}
                                aria-controls={`settings-panel-${section.id}`}
                                onClick={() => {
                                    setActiveSection(section.id);
                                    setVisitedSections((current) => new Set(current).add(section.id));
                                }}
                                className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition ${
                                    activeSection === section.id
                                        ? 'border-primary-600 text-primary-700'
                                        : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                                }`}
                            >
                                <i className={`fas ${section.icon}`} aria-hidden="true"></i>
                                {section.label}
                            </button>
                        ))}
                    </div>
                </nav>

                <div
                    role="tabpanel"
                    id="settings-panel-institutions"
                    aria-labelledby="settings-tab-institutions"
                    hidden={activeSection !== 'institutions'}
                    className="min-w-0"
                >
                {managedInstitution ? (
                    <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-black text-slate-900">Academic structure</h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setManagedInstitution(null);
                                    setManagedLevel(undefined);
                                }}
                                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50"
                            >
                                <i className="fas fa-arrow-left mr-2"></i>All institutions
                            </button>
                        </div>
                        <LevelManagement
                            embedded
                            institutionName={encodeURIComponent(managedInstitution)}
                            level={managedLevel}
                            onLevelChange={setManagedLevel}
                        />
                    </section>
                ) : (
                <Card className="p-0 overflow-hidden border-none shadow-xl shadow-slate-200/50 mb-10">
                    <div className="border-b border-slate-300 bg-slate-100 px-4 py-3">
                        <h2 className="text-sm font-black text-slate-700 uppercase tracking-wide">
                            Institution Management
                        </h2>
                    </div>
                    <div className="p-4 sm:p-5">
                        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
                            <input
                                type="text"
                                value={newInstitutionName}
                                onChange={(e) => setNewInstitutionName(e.target.value)}
                                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
                                placeholder="Enter Institution Name (e.g., Ho Poly)"
                            />
                            <button
                                onClick={handleAddInstitution}
                                disabled={saving || !newInstitutionName.trim()}
                                className="rounded-md bg-primary-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-primary-700 disabled:opacity-40"
                            >
                                {saving ? 'Adding...' : 'Add Institution'}
                            </button>
                        </div>

                        <div className="overflow-x-auto rounded-md border border-slate-300">
                            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                                <thead>
                                    <tr className="bg-slate-100 text-slate-700">
                                        {['#', 'Institution', 'Levels & students', 'Actions'].map(heading => (
                                            <th key={heading} scope="col" className="border border-slate-300 px-3 py-2.5 text-[10px] font-black uppercase tracking-wide">
                                                {heading}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td colSpan={4} className="border border-slate-200 px-4 py-8 text-center text-sm text-slate-500">Loading institutions...</td>
                                        </tr>
                                    ) : manageableInstitutions.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="border border-slate-200 px-4 py-8 text-center text-sm text-slate-500">No institutions configured.</td>
                                        </tr>
                                    ) : manageableInstitutions.map((inst, index) => (
                                        <tr key={inst.id} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50">
                                            <td className="w-12 border border-slate-200 px-3 py-2.5 text-right tabular-nums text-slate-500">{index + 1}</td>
                                            <td className="border border-slate-200 px-3 py-2.5 font-semibold text-slate-900">{inst.name}</td>
                                            <td className="border border-slate-200 px-3 py-2.5">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setManagedInstitution(inst.name);
                                                        setManagedLevel(undefined);
                                                    }}
                                                    className="font-semibold text-primary-700 hover:underline"
                                                >
                                                    Manage levels & students
                                                </button>
                                            </td>
                                            <td className="border border-slate-200 px-3 py-2.5">
                                                {isSuperAdmin && (
                                                    <button
                                                        onClick={() => handleDeleteInstitution(inst.id, inst.name)}
                                                        disabled={deleting === inst.id}
                                                        className="font-semibold text-red-600 hover:underline disabled:opacity-50"
                                                    >
                                                        {deleting === inst.id ? 'Deleting...' : 'Remove'}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </Card>
                )}
                </div>
                {isSuperAdmin && (
                    <>
                <div role="tabpanel" id="settings-panel-students" aria-labelledby="settings-tab-students" hidden={activeSection !== 'students'} className="min-w-0">
                    {visitedSections.has('students') && <StudentDirectory embedded />}
                </div>
                <div role="tabpanel" id="settings-panel-enrollment" aria-labelledby="settings-tab-enrollment" hidden={activeSection !== 'enrollment'} className="min-w-0">
                    {visitedSections.has('enrollment') && <StudentEnrollment embedded />}
                </div>
                <div role="tabpanel" id="settings-panel-roles" aria-labelledby="settings-tab-roles" hidden={activeSection !== 'roles'} className="min-w-0">
                    {visitedSections.has('roles') && <AdminRoles embedded />}
                </div>
                <div role="tabpanel" id="settings-panel-membership" aria-labelledby="settings-tab-membership" hidden={activeSection !== 'membership'} className="min-w-0">
                    {visitedSections.has('membership') && <MembershipPricing embedded />}
                </div>
                    </>
                )}
            </Container>

            <Modal
                isOpen={!!confirmModal}
                onClose={() => setConfirmModal(null)}
                title={confirmModal?.title || 'Confirm Action'}
                variant={confirmModal?.variant || 'info'}
                footer={
                    <>
                        <button 
                            onClick={() => setConfirmModal(null)}
                            className="flex-1 py-4 bg-slate-100 text-slate-900 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-200 transition-all"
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

export default Settings;
