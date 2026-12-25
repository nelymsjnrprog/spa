import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Navbar, Container, Card, Modal } from '../ui/Layout';
import { userService } from '../services/userService';
import { adminService } from '../services/adminService';
import { collection, getDocs, query, where, limit } from 'firebase/firestore';
import { db } from '../core/firebase';
import { UserProfile, PaymentRecord } from '../core/types';
import { useAuth } from '../auth/AuthProvider';
import { institutionService, Institution } from '../services/institutionService';
import { membershipService } from '../services/membershipService';

type PaymentFilter = 'all' | 'paid' | 'unpaid';
type AccountFilter = 'all' | 'active' | 'blocked';

interface StudentFilters {
  payment: PaymentFilter;
  level: string;
  institution: string;
  account: AccountFilter;
}

const EMPTY_FILTERS: StudentFilters = {
  payment: 'all',
  level: '',
  institution: '',
  account: 'all'
};

const StudentDirectory: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { profile, user } = useAuth();
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<StudentFilters>(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] = useState<StudentFilters>(EMPTY_FILTERS);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const filterContainerRef = useRef<HTMLDivElement>(null);
  const [confirmModal, setConfirmModal] = useState<{ 
    type: 'delete' | 'block' | 'unblock' | 'promote' | 'mark_paid' | 'mark_unpaid'; 
    student: UserProfile; 
  } | null>(null);

  const isSuperAdmin = adminService.getEffectivePermission(profile) === 'super_admin';
  const PageWrapper = embedded ? React.Fragment : Container;

  useEffect(() => {
    if (!isSuperAdmin) return;

    // Subscribe to real-time student list
    const unsubscribe = userService.subscribeToUsers((data) => {
      setStudents(data.filter(u => u.role === 'student'));
      setLoading(false);
    });
    const unsubscribeInstitutions = institutionService.subscribeToInstitutions(setInstitutions);

    // Load payment records once
    const fetchPayments = async () => {
      try {
        const q = query(collection(db, 'payments'), where('status', '==', 'success'), limit(1000));
        const snap = await getDocs(q);
        setPayments(snap.docs.map(d => ({ id: d.id, ...d.data() } as PaymentRecord)));
      } catch { /* non-critical */ }
    };
    fetchPayments();

    return () => {
      unsubscribe();
      unsubscribeInstitutions();
    };
  }, [isSuperAdmin]);

  useEffect(() => {
    if (!isFilterOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !filterContainerRef.current?.contains(event.target)) {
        setIsFilterOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFilterOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFilterOpen]);

  const isPaid = (student: UserProfile): { paid: boolean; method: 'manual' | 'uid' | 'email' | 'none' } => {
    if (student.membershipStatus === 'active') return { paid: true, method: 'manual' };
    
    // Check for level-specific payment
    const currentLevel = student.level || '100';
    const hasLevelPayment = payments.some(p => 
      p.status === 'success' && 
      p.formLevel === currentLevel && 
      (p.userId === student.uid || (student.email && p.email?.toLowerCase() === student.email.toLowerCase()))
    );

    if (hasLevelPayment) return { paid: true, method: 'uid' };
    return { paid: false, method: 'none' };
  };

  const allInstitutions = useMemo((): string[] => {
    return institutions.map(institution => institution.name);
  }, [institutions]);

  const allLevels = useMemo((): string[] => {
    const set = new Set<string>();
    students.forEach(s => set.add(s.level || '100'));
    return Array.from(set).sort((a, b) => parseInt(a) - parseInt(b));
  }, [students]);


  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      const paid = isPaid(s).paid;
      if (appliedFilters.payment === 'paid' && !paid) return false;
      if (appliedFilters.payment === 'unpaid' && paid) return false;
      // Level filter
      if (appliedFilters.level && (s.level || '100') !== appliedFilters.level) return false;
      // Institution filter
      if (appliedFilters.institution && s.institution !== appliedFilters.institution) return false;
      // Account status filter
      if (appliedFilters.account === 'active' && s.isBlocked) return false;
      if (appliedFilters.account === 'blocked' && !s.isBlocked) return false;
      // Search filter
      const q = searchQuery.toLowerCase();
      if (q && !(
        (s.displayName || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
      )) return false;
      return true;
    });
  }, [students, payments, appliedFilters, searchQuery]);

  const sortedStudents = useMemo(() => [...filteredStudents].sort((a, b) => {
    const levelA = (a.level || '100').toLowerCase() === 'candidate' ? 400 : parseInt(a.level || '100', 10);
    const levelB = (b.level || '100').toLowerCase() === 'candidate' ? 400 : parseInt(b.level || '100', 10);
    return levelA - levelB || (a.displayName || '').localeCompare(b.displayName || '');
  }), [filteredStudents]);

  const activeFilterCount = Number(appliedFilters.payment !== 'all')
    + Number(!!appliedFilters.level)
    + Number(!!appliedFilters.institution)
    + Number(appliedFilters.account !== 'all');

  const updateDraftFilter = <K extends keyof StudentFilters>(key: K, value: StudentFilters[K]) => {
    setDraftFilters(current => ({ ...current, [key]: value }));
  };

  const applyFilters = () => {
    setAppliedFilters(draftFilters);
    setIsFilterOpen(false);
  };

  const resetFilters = () => {
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setSearchQuery('');
    setIsFilterOpen(false);
  };

  // ─── Actions ────────────────────────────────────────────────────────────────
  const executeAction = async () => {
    if (!confirmModal) return;
    const { type, student } = confirmModal;
    setConfirmModal(null);
    setActionLoading(student.uid);
    try {
      if (type === 'delete') {
        await userService.deleteUserData(student.uid);
        await adminService.logAction(user!.uid, profile!.displayName, 'STUDENT_REMOVED',
          `Removed student ${student.displayName} (${student.email}) from ${student.institution}`);
      } else if (type === 'block') {
        await userService.updateUserProfile(student.uid, { isBlocked: true });
        await adminService.logAction(user!.uid, profile!.displayName, 'STUDENT_BLOCKED',
          `Blocked access for ${student.displayName}`);
      } else if (type === 'unblock') {
        await userService.updateUserProfile(student.uid, { isBlocked: false });
        await adminService.logAction(user!.uid, profile!.displayName, 'STUDENT_UNBLOCKED',
          `Restored access for ${student.displayName}`);
      } else if (type === 'promote') {
        const next = (parseInt(student.level || '100') + 100).toString();
        await userService.updateUserProfile(student.uid, { 
          level: next,
          membershipStatus: 'pending',
          paid: false
        });
        await adminService.logAction(user!.uid, profile!.displayName, 'STUDENT_PROMOTED',
          `Promoted ${student.displayName} to Level ${next}`);
      } else if (type === 'mark_paid') {
        await userService.updateUserProfile(student.uid, { 
          membershipStatus: 'active',
          paid: true 
        });
        await adminService.logAction(user!.uid, profile!.displayName, 'STUDENT_PAID_MANUAL',
          `Manually marked ${student.displayName} as PAID`);
      } else if (type === 'mark_unpaid') {
        const revokedPaymentIds = new Set(await membershipService.revokeStudentPayments(student));
        setPayments(current => current.map(payment => (
          payment.id && revokedPaymentIds.has(payment.id)
            ? { ...payment, status: 'revoked' }
            : payment
        )));
        await adminService.logAction(user!.uid, profile!.displayName, 'STUDENT_PAYMENT_REVOKED',
          `Revoked successful payment records for ${student.displayName} across all levels`);
      }
    } catch (err: any) {
      console.error(`Action [${type}] failed:`, err);
      alert(`Action failed: ${err.message || 'Unknown error'}. If you are trying to delete a student, ensure your Cloud Functions are deployed and you have Super Admin permissions.`);
    } finally {
      setActionLoading(null);
    }
  };

  // ─── Guard: Super Admin only ─────────────────────────────────────────────────
  if (!isSuperAdmin) {
    return (
      <div className={embedded ? '' : 'min-h-screen bg-slate-50'}>
        {!embedded && <Navbar />}
        <PageWrapper>
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <i className="fas fa-shield-alt text-6xl text-slate-200 mb-4"></i>
            <h2 className="text-2xl font-black text-black">Super Admin Access Required</h2>
            <p className="text-black mt-2">This panel is restricted to Super Administrators.</p>
            {!embedded && (
              <Link to="/admin" className="mt-6 inline-block bg-primary-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-primary-700 transition">
                Return to Dashboard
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

        {/* ── Header ────────────────────────────────────────────────────────── */}
        <div className="mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            {!embedded && (
              <Link to="/admin/settings" className="text-primary-600 text-sm font-bold flex items-center mb-2 hover:translate-x-[-4px] transition-transform w-fit">
                <i className="fas fa-arrow-left mr-2"></i> Back to Settings
              </Link>
            )}
            <h1 className="text-2xl sm:text-3xl font-black text-black tracking-tight">Student Directory</h1>
          </div>

          <div ref={filterContainerRef} className="relative w-full sm:w-[22rem]">
            <div className="flex items-center rounded-xl border border-slate-200 bg-white shadow-sm transition-all focus-within:ring-2 focus-within:ring-primary-500">
              <i className="fas fa-search ml-4 text-xs text-slate-400" aria-hidden="true"></i>
              <input
                type="text"
                placeholder="Search name or email..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                aria-label="Search students by name or email"
                className="min-w-0 flex-1 border-0 bg-transparent px-3 py-3 text-sm outline-none focus:ring-0"
              />
              <button
                type="button"
                onClick={() => {
                  setDraftFilters(appliedFilters);
                  setIsFilterOpen(open => !open);
                }}
                aria-label={`Filters${activeFilterCount ? `, ${activeFilterCount} active` : ''}`}
                aria-expanded={isFilterOpen}
                className={`relative mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  isFilterOpen ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                <i className="fas fa-filter text-sm" aria-hidden="true"></i>
                {activeFilterCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-600 px-1 text-[9px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {isFilterOpen && (
              <div className="absolute left-0 right-0 z-30 mt-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xl animate-in fade-in slide-in-from-top-2 duration-150 sm:left-auto sm:right-0 sm:w-[22rem]">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-slate-600">
                    Payment Status
                    <select
                      value={draftFilters.payment}
                      onChange={event => updateDraftFilter('payment', event.target.value as PaymentFilter)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
                    >
                      <option value="all">All</option>
                      <option value="paid">Paid</option>
                      <option value="unpaid">Unpaid / Pending</option>
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-600">
                    Academic Level
                    <select
                      value={draftFilters.level}
                      onChange={event => updateDraftFilter('level', event.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
                    >
                      <option value="">All Levels</option>
                      {allLevels.map(level => (
                        <option key={level} value={level}>{level.toLowerCase() === 'candidate' ? 'Candidate' : `Level ${level}`}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-600">
                    Institution
                    <select
                      value={draftFilters.institution}
                      onChange={event => updateDraftFilter('institution', event.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
                    >
                      <option value="">All Institutions</option>
                      {allInstitutions.map(institution => (
                        <option key={institution} value={institution}>{institution}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-600">
                    Account Status
                    <select
                      value={draftFilters.account}
                      onChange={event => updateDraftFilter('account', event.target.value as AccountFilter)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
                    >
                      <option value="all">All</option>
                      <option value="active">Active</option>
                      <option value="blocked">Blocked</option>
                    </select>
                  </label>
                </div>
                <div className="mt-4 flex flex-col-reverse gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:justify-between">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                  >
                    Reset Filters
                  </button>
                  <button
                    type="button"
                    onClick={applyFilters}
                    className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-700"
                  >
                    Apply Filters
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Spreadsheet-style student table ──────────────────────────────── */}
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span>Student records</span>
          <span>{filteredStudents.length} of {students.length}</span>
        </div>
        <Card className="overflow-hidden border border-slate-300 shadow-sm">
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[1450px] border-collapse text-left text-xs">
              <thead>
                <tr>
                  {['#', 'Student', 'Email', 'Phone', 'Institution', 'Program', 'Level', 'Payment', 'Joined', 'Account status', 'Actions'].map((heading) => (
                    <th key={heading} scope="col" className="sticky top-0 z-10 border border-slate-300 bg-slate-100 px-3 py-3 text-[10px] font-black uppercase tracking-wide text-slate-700">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={11} className="border border-slate-300 px-6 py-16 text-center font-medium text-slate-500">
                      <i className="fas fa-circle-notch mb-3 block animate-spin text-xl"></i>
                      Loading student records...
                    </td>
                  </tr>
                ) : sortedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="border border-slate-300 px-6 py-16 text-center italic text-slate-500">
                      No students match your filters.
                    </td>
                  </tr>
                ) : (
                  sortedStudents.map((student, index) => {
                    const paid = isPaid(student);
                    const isWorking = actionLoading === student.uid;
                    const canPromote = parseInt(student.level || '100', 10) < 300;
                    return (
                      <tr key={student.uid} className={`odd:bg-white even:bg-slate-50 hover:bg-sky-50 ${student.isBlocked ? 'text-red-900' : 'text-slate-800'} ${isWorking ? 'opacity-50' : ''}`}>
                        <td className="border border-slate-200 px-3 py-2.5 text-right tabular-nums text-slate-500">{index + 1}</td>
                        <td className="border border-slate-200 px-3 py-2.5 font-semibold">{student.displayName || 'Unnamed'}</td>
                        <td className="border border-slate-200 px-3 py-2.5">{student.email || '—'}</td>
                        <td className="border border-slate-200 px-3 py-2.5">{student.phoneNumber || '—'}</td>
                        <td className="border border-slate-200 px-3 py-2.5">{student.institution || '—'}</td>
                        <td className="border border-slate-200 px-3 py-2.5">{student.program || '—'}</td>
                        <td className="border border-slate-200 px-3 py-2.5">{(student.level || '100').toLowerCase() === 'candidate' ? 'Candidate' : `Level ${student.level || '100'}`}</td>
                        <td className={`border border-slate-200 px-3 py-2.5 font-semibold ${paid.paid ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {paid.paid ? 'Paid' : 'Unpaid'}
                        </td>
                        <td className="border border-slate-200 px-3 py-2.5 whitespace-nowrap">
                          {student.createdAt ? new Date(student.createdAt).toLocaleDateString() : 'Legacy'}
                        </td>
                        <td className="border border-slate-200 px-3 py-2.5">{student.isBlocked ? 'Blocked' : 'Active'}</td>
                        <td className="border border-slate-200 px-3 py-2.5">
                          {isWorking ? (
                            <span className="font-semibold text-primary-600">Working...</span>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => canPromote && setConfirmModal({ type: 'promote', student })}
                                disabled={!canPromote}
                                title={canPromote ? 'Promote student' : 'Already at maximum level'}
                                aria-label={`Promote ${student.displayName}`}
                                className="rounded px-2 py-1 text-primary-700 hover:bg-primary-50 disabled:cursor-not-allowed disabled:text-slate-300"
                              >
                                <i className="fas fa-level-up-alt"></i>
                              </button>
                              <button
                                onClick={() => setConfirmModal({ type: student.isBlocked ? 'unblock' : 'block', student })}
                                title={student.isBlocked ? 'Unblock student' : 'Block student'}
                                aria-label={`${student.isBlocked ? 'Unblock' : 'Block'} ${student.displayName}`}
                                className="rounded px-2 py-1 text-amber-700 hover:bg-amber-50"
                              >
                                <i className={`fas ${student.isBlocked ? 'fa-unlock' : 'fa-lock'}`}></i>
                              </button>
                              <button
                                onClick={() => setConfirmModal({ type: paid.paid ? 'mark_unpaid' : 'mark_paid', student })}
                                title={paid.paid ? 'Revoke paid status' : 'Mark as paid'}
                                aria-label={`${paid.paid ? 'Revoke payment for' : 'Mark paid'} ${student.displayName}`}
                                className={`rounded px-2 py-1 hover:bg-emerald-50 ${paid.paid ? 'text-amber-700' : 'text-emerald-700'}`}
                              >
                                <i className={`fas ${paid.paid ? 'fa-times-circle' : 'fa-money-bill-wave'}`}></i>
                              </button>
                              <button
                                onClick={() => setConfirmModal({ type: 'delete', student })}
                                title="Remove student"
                                aria-label={`Remove ${student.displayName}`}
                                className="rounded px-2 py-1 text-red-600 hover:bg-red-50"
                              >
                                <i className="fas fa-trash-alt"></i>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

      </PageWrapper>

      {/* Centralized Confirmation Modal */}
      <Modal
        isOpen={!!confirmModal}
        onClose={() => setConfirmModal(null)}
        title={
          confirmModal?.type === 'delete' ? 'Remove Student' :
          confirmModal?.type === 'block' ? 'Block Access' :
          confirmModal?.type === 'unblock' ? 'Restore Access' :
          confirmModal?.type === 'mark_paid' ? 'Authorize Payment' :
          confirmModal?.type === 'mark_unpaid' ? 'Revoke Payment' :
          'Promote Student'
        }
        variant={
          confirmModal?.type === 'delete' || confirmModal?.type === 'block' || confirmModal?.type === 'mark_unpaid' 
            ? 'danger' 
            : 'info'
        }
        footer={
          <>
            <button
              onClick={() => setConfirmModal(null)}
              className="flex-1 py-3 rounded-xl bg-slate-100 text-black font-bold hover:bg-slate-200 transition"
            >
              Cancel
            </button>
            <button
              onClick={executeAction}
              className={`flex-1 py-3 rounded-xl font-black text-white transition active:scale-95 shadow-xl ${
                confirmModal?.type === 'delete' || confirmModal?.type === 'block' || confirmModal?.type === 'mark_unpaid'
                  ? 'bg-red-600 hover:bg-red-700 shadow-red-200'
                  : 'bg-primary-600 hover:bg-primary-700 shadow-primary-200'
              }`}
            >
              Confirm
            </button>
          </>
        }
      >
        {confirmModal && (
          <div className="text-center">
            <p className="mb-4">
              Action for <span className="font-bold text-black">{confirmModal.student.displayName}</span>
            </p>
            {confirmModal.type === 'delete' && (
              <p className="text-xs text-red-600 font-bold bg-red-50 p-3 rounded-xl">
                <i className="fas fa-exclamation-triangle mr-2"></i>
                This will PERMANENTLY delete this student's profile and all examination records. This cannot be undone.
              </p>
            )}
            {confirmModal.type === 'block' && (
              <p>Are you sure you want to block this student's access to the platform?</p>
            )}
            {confirmModal.type === 'unblock' && (
              <p>Are you sure you want to restore access for this student?</p>
            )}
            {confirmModal.type === 'promote' && (
              <p>Advance student to <span className="font-bold text-black">Level {(parseInt(confirmModal.student.level || '100') + 100)}</span>?</p>
            )}
            {confirmModal.type === 'mark_paid' && (
              <p>Grant full access to this student? They will be marked as having paid manually.</p>
            )}
            {confirmModal.type === 'mark_unpaid' && (
              <p>Revoke all successful payments for this student across every level? Their premium access will be removed, but payment records will remain in the registry as revoked.</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default StudentDirectory;
