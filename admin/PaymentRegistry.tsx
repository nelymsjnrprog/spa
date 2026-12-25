import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Navbar, Container, Card } from '../ui/Layout';
import { useAuth } from '../auth/AuthProvider';
import { adminService } from '../services/adminService';
import { membershipService } from '../services/membershipService';
import { PaymentRecord, UserProfile } from '../core/types';
import { userService } from '../services/userService';

type PaymentStatusFilter = 'all' | PaymentRecord['status'];

const PaymentRegistry: React.FC = () => {
   const { profile } = useAuth();
   const effectivePerm = adminService.getEffectivePermission(profile);
   const isSuperAdmin = effectivePerm === 'super_admin';
   const canViewFinances = isSuperAdmin || effectivePerm === 'institution_admin';

   const [payments, setPayments] = useState<PaymentRecord[]>([]);
   const [students, setStudents] = useState<UserProfile[]>([]);
   const [loading, setLoading] = useState(true);
   const [loadError, setLoadError] = useState('');
   const [searchQuery, setSearchQuery] = useState('');
   const [statusFilter, setStatusFilter] = useState<PaymentStatusFilter>('all');

   const fetchFinanceData = useCallback(async () => {
      setLoading(true);
      setLoadError('');
      try {
         const [paymentData, userData] = await Promise.all([
            membershipService.getRecentPayments(100),
            userService.getAllUsers()
         ]);
         setPayments(paymentData);
         setStudents(userData.filter((user) => user.role === 'student'));
      } catch (err) {
         console.error("Failed to fetch finance records:", err);
         setLoadError("Unable to load payment and student records. Please refresh.");
      } finally {
         setLoading(false);
      }
   }, []);

   useEffect(() => {
      if (canViewFinances) void fetchFinanceData();
   }, [canViewFinances, fetchFinanceData]);

   const studentsById = useMemo(
      () => new Map(students.map((student) => [student.uid, student])),
      [students]
   );
   const studentsByEmail = useMemo(
      () => new Map(students.map((student) => [(student.email || '').trim().toLowerCase(), student])),
      [students]
   );
   const assignedInstitutions = useMemo(
      () => new Set((profile?.assignedInstitutions || []).map((name) => name.trim().toLowerCase())),
      [profile?.assignedInstitutions]
   );

   const visibleRows = useMemo(() => payments.map((payment) => {
      const student = (payment.userId ? studentsById.get(payment.userId) : undefined)
         || studentsByEmail.get((payment.email || '').trim().toLowerCase());
      return { payment, student };
   }).filter(({ student }) => (
      isSuperAdmin || (!!student && assignedInstitutions.has((student.institution || '').trim().toLowerCase()))
   )), [payments, studentsById, studentsByEmail, isSuperAdmin, assignedInstitutions]);

   const filteredRows = useMemo(() => {
      const search = searchQuery.trim().toLowerCase();
      return visibleRows.filter(({ payment, student }) => {
         if (statusFilter !== 'all' && payment.status !== statusFilter) return false;
         if (!search) return true;
         return [
            student?.displayName,
            payment.email,
            student?.phoneNumber,
            student?.institution,
            student?.program,
            payment.formLevel,
            payment.reference
         ].some((value) => (value || '').toLowerCase().includes(search));
      });
   }, [visibleRows, searchQuery, statusFilter]);

   if (!canViewFinances) {
      return (
         <div className="min-h-screen bg-slate-50">
            <Navbar />
            <Container>
               <div className="flex flex-col items-center justify-center py-32">
                  <i className="fas fa-shield-halved text-6xl text-slate-200 mb-6"></i>
                  <h1 className="text-2xl font-bold text-black mb-2">Access Restricted</h1>
                  <p className="text-black">You don't have permission to access finance records.</p>
                  <Link to="/admin" className="mt-6 text-primary-600 font-bold hover:underline">
                     <i className="fas fa-arrow-left mr-2"></i>Back to Dashboard
                  </Link>
               </div>
            </Container>
         </div>
      );
   }

   return (
      <div className="min-h-screen bg-slate-50">
         <Navbar />
         <Container>
            <div className="flex flex-col gap-4 mb-6 sm:flex-row sm:items-center sm:justify-between">
               <div className="grid w-full grid-cols-2 gap-3">
                  <div className="px-3 py-2 bg-white rounded-xl shadow-sm border border-slate-100 sm:px-4">
                     <p className="text-[10px] font-black text-black uppercase tracking-widest">Total Revenue</p>
                     <p className="text-lg font-black text-black">
                        {visibleRows.reduce((acc, { payment }) => acc + (payment.status === 'success' ? payment.amount : 0), 0).toLocaleString()} <span className="text-xs text-black">GHS</span>
                     </p>
                  </div>
                  <div className="px-3 py-2 bg-white rounded-xl shadow-sm border border-slate-100 sm:px-4">
                     <p className="text-[10px] font-black text-black uppercase tracking-widest">Successful Transactions</p>
                     <p className="text-lg font-black text-black">
                        {visibleRows.filter(({ payment }) => payment.status === 'success').length}
                     </p>
                  </div>
               </div>
               <button
                  onClick={() => void fetchFinanceData()}
                  disabled={loading}
                  className="flex items-center space-x-2 self-end px-4 py-2 bg-primary-50 text-primary-600 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-primary-100 transition-colors sm:self-auto"
               >
                  <i className={`fas fa-sync-alt ${loading ? 'animate-spin' : ''}`}></i>
                  <span>Refresh</span>
               </button>
            </div>

            <div className="mb-3 flex flex-col gap-3 sm:flex-row">
               <label className="relative min-w-0 flex-1">
                  <span className="sr-only">Search payment records</span>
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
                  <input
                     type="search"
                     value={searchQuery}
                     onChange={(event) => setSearchQuery(event.target.value)}
                     placeholder="Search student, email, institution or reference"
                     className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
                  />
               </label>
               <label>
                  <span className="sr-only">Filter by payment status</span>
                  <select
                     value={statusFilter}
                     onChange={(event) => setStatusFilter(event.target.value as PaymentStatusFilter)}
                     className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-primary-500 sm:w-auto"
                  >
                     <option value="all">All statuses</option>
                     <option value="success">Successful</option>
                     <option value="pending">Pending</option>
                     <option value="failed">Failed</option>
                     <option value="revoked">Revoked</option>
                  </select>
               </label>
            </div>

            {loadError && (
               <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {loadError}
               </div>
            )}

            <Card className="overflow-hidden border border-slate-300 shadow-sm">
               <div className="max-h-[70vh] overflow-auto">
                  <table className="w-full min-w-[1450px] border-collapse text-left text-xs">
                     <thead>
                        <tr className="bg-slate-100 text-slate-700">
                           {['#', 'Student name', 'Email', 'Phone', 'Institution', 'Program', 'Level paid for', 'Amount (GHS)', 'Payment date', 'Reference', 'Payment status', 'Account'].map((heading) => (
                              <th key={heading} scope="col" className="sticky top-0 z-10 border border-slate-300 bg-slate-100 px-3 py-3 text-[10px] font-black uppercase tracking-wide">
                                 {heading}
                              </th>
                           ))}
                        </tr>
                     </thead>
                     <tbody>
                        {loading && visibleRows.length === 0 ? (
                           <tr>
                              <td colSpan={12} className="border border-slate-300 px-6 py-16 text-center font-medium text-slate-500">
                                 <i className="fas fa-circle-notch mb-3 block animate-spin text-xl"></i>
                                 Loading student payment records...
                              </td>
                           </tr>
                        ) : filteredRows.length === 0 ? (
                           <tr>
                              <td colSpan={12} className="border border-slate-300 px-6 py-16 text-center italic text-slate-500">
                                 {searchQuery || statusFilter !== 'all' ? 'No records match these filters.' : 'No payment records found.'}
                              </td>
                           </tr>
                        ) : (
                           filteredRows.map(({ payment, student }, index) => (
                              <tr key={payment.id || payment.reference} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50">
                                 <td className="border border-slate-200 px-3 py-2.5 text-right tabular-nums text-slate-500">{index + 1}</td>
                                 <td className="border border-slate-200 px-3 py-2.5 font-semibold text-slate-900">{student?.displayName || 'Student record unavailable'}</td>
                                 <td className="border border-slate-200 px-3 py-2.5">{student?.email || payment.email}</td>
                                 <td className="border border-slate-200 px-3 py-2.5">{student?.phoneNumber || '—'}</td>
                                 <td className="border border-slate-200 px-3 py-2.5">{student?.institution || '—'}</td>
                                 <td className="border border-slate-200 px-3 py-2.5">{student?.program || '—'}</td>
                                 <td className="border border-slate-200 px-3 py-2.5">{payment.formLevel === 'Candidate' ? payment.formLevel : `Level ${payment.formLevel}`}</td>
                                 <td className="border border-slate-200 px-3 py-2.5 text-right font-semibold tabular-nums">{payment.amount.toLocaleString()}</td>
                                 <td className="border border-slate-200 px-3 py-2.5">
                                    {new Date(payment.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                                 </td>
                                 <td className="border border-slate-200 px-3 py-2.5">
                                    <div className="flex items-center gap-2">
                                       <span className="font-mono">{payment.reference}</span>
                                       <button
                                          onClick={() => void navigator.clipboard.writeText(payment.reference)}
                                          className="text-slate-400 hover:text-primary-600"
                                          title="Copy reference"
                                          aria-label={`Copy reference ${payment.reference}`}
                                       >
                                          <i className="far fa-copy"></i>
                                       </button>
                                    </div>
                                 </td>
                                 <td className="border border-slate-200 px-3 py-2.5 capitalize">{payment.status}</td>
                                 <td className="border border-slate-200 px-3 py-2.5">
                                    {student ? (student.membershipStatus === 'active' || student.paid === true ? 'Active' : 'Pending') : '—'}
                                 </td>
                              </tr>
                           ))
                        )}
                     </tbody>
                  </table>
               </div>
            </Card>
            <p className="mt-2 text-[11px] text-slate-500">Showing {filteredRows.length} of {visibleRows.length} records · latest 100 transactions</p>
         </Container>
      </div>
   );
};

export default PaymentRegistry;
