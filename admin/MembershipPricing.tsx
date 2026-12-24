import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Navbar, Container, Card } from '../ui/Layout';
import { useAuth } from '../auth/AuthProvider';
import { adminService } from '../services/adminService';
import { membershipService } from '../services/membershipService';
import { MembershipSettings } from '../core/types';

const LEVELS = [
   { key: '100', label: 'Level 100', formKey: 'form1' as keyof MembershipSettings },
   { key: '200', label: 'Level 200', formKey: 'form2' as keyof MembershipSettings },
   { key: '300', label: 'Level 300', formKey: 'form3' as keyof MembershipSettings },
   { key: 'Candidate', label: 'Candidate', formKey: 'candidate' as keyof MembershipSettings },
];

const MembershipPricing: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
   const { profile } = useAuth();
   const effectivePerm = adminService.getEffectivePermission(profile);
   const isSuperAdmin = effectivePerm === 'super_admin';
   const PageWrapper = embedded ? React.Fragment : Container;

   const [settings, setSettings] = useState<MembershipSettings>({
      form1: { paymentRequired: false, price: 0 },
      form2: { paymentRequired: false, price: 0 },
      form3: { paymentRequired: false, price: 0 },
      candidate: { paymentRequired: false, price: 0 },
   });
   const [loading, setLoading] = useState(true);
   const [saving, setSaving] = useState(false);
   const [saved, setSaved] = useState(false);

   useEffect(() => {
      const unsub = membershipService.subscribeMembershipSettings((data) => {
         setSettings(data);
         setLoading(false);
      });
      return () => unsub();
   }, []);

   const handleToggle = (formKey: keyof MembershipSettings) => {
      setSettings(prev => ({
         ...prev,
         [formKey]: {
            ...prev[formKey],
            paymentRequired: !prev[formKey].paymentRequired,
            price: !prev[formKey].paymentRequired ? prev[formKey].price || 0 : 0,
         }
      }));
      setSaved(false);
   };

   const handlePriceChange = (formKey: keyof MembershipSettings, value: string) => {
      const price = parseFloat(value) || 0;
      setSettings(prev => ({
         ...prev,
         [formKey]: { ...prev[formKey], price }
      }));
      setSaved(false);
   };

   const handleSaveAll = async () => {
      setSaving(true);
      try {
         await membershipService.updateAllSettings(settings);
         await adminService.logAction(
            profile!.uid,
            profile!.displayName,
            'Updated Membership Pricing',
            `Form1: ${settings.form1.paymentRequired ? settings.form1.price + ' GHS' : 'Free'}, Form2: ${settings.form2.paymentRequired ? settings.form2.price + ' GHS' : 'Free'}, Form3: ${settings.form3.paymentRequired ? settings.form3.price + ' GHS' : 'Free'}, Candidate: ${settings.candidate.paymentRequired ? settings.candidate.price + ' GHS' : 'Free'}`
         );
         setSaved(true);
         setTimeout(() => setSaved(false), 3000);
      } catch (err) {
         console.error("Save error:", err);
         alert("Failed to save membership settings. Check Firestore permissions.");
      }
      setSaving(false);
   };

   if (!isSuperAdmin) {
      return (
         <div className={embedded ? '' : 'min-h-screen bg-slate-50'}>
            {!embedded && <Navbar />}
            <PageWrapper>
               <div className="flex flex-col items-center justify-center py-16">
                  <i className="fas fa-shield-halved text-6xl text-slate-200 mb-6"></i>
                  <h1 className="text-2xl font-bold text-black mb-2">Access Restricted</h1>
                  <p className="text-black">Only Super Admins can manage membership pricing.</p>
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
            <div className="mb-5">
               {!embedded && (
                  <Link to="/admin/settings" className="text-primary-600 text-sm font-bold flex items-center mb-2 hover:translate-x-[-4px] transition-transform w-fit">
                     <i className="fas fa-arrow-left mr-2"></i> Back to Settings
                  </Link>
               )}
               <h1 className="text-xl font-bold text-black tracking-tight">Membership & Pricing</h1>
            </div>

            {loading ? (
               <Card className="p-8 text-center text-sm font-medium text-slate-500">Loading pricing...</Card>
            ) : (
               <Card className="overflow-hidden border border-slate-300 shadow-sm">
                  <div className="overflow-x-auto">
                     <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                        <thead>
                           <tr className="bg-slate-100 text-slate-700">
                              {['Level', 'Require payment', 'Price (GHS)', 'Access'].map((heading) => (
                                 <th key={heading} scope="col" className="border border-slate-300 px-4 py-3 text-[10px] font-black uppercase tracking-wide">
                                    {heading}
                                 </th>
                              ))}
                           </tr>
                        </thead>
                        <tbody>
                     {LEVELS.map(({ key, label, formKey }) => {
                        const levelSettings = settings[formKey] || { paymentRequired: false, price: 0 };
                        return (
                           <tr key={key} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50">
                              <td className="border border-slate-200 px-4 py-3 font-semibold text-slate-900">{label}</td>
                              <td className="border border-slate-200 px-4 py-3">
                                 <button
                                    type="button"
                                    role="switch"
                                    aria-checked={levelSettings.paymentRequired}
                                    aria-label={`Require payment for ${label}`}
                                    onClick={() => handleToggle(formKey)}
                                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${levelSettings.paymentRequired ? 'bg-primary-600' : 'bg-slate-300'}`}
                                 >
                                    <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${levelSettings.paymentRequired ? 'translate-x-5' : 'translate-x-0.5'}`}></span>
                                 </button>
                              </td>
                              <td className="border border-slate-200 px-4 py-3">
                                 <div className="relative max-w-[180px]">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">GHS</span>
                                    <input
                                       type="number"
                                       min="0"
                                       step="0.01"
                                       value={levelSettings.price || ''}
                                       onChange={(e) => handlePriceChange(formKey, e.target.value)}
                                       disabled={!levelSettings.paymentRequired}
                                       aria-label={`${label} price`}
                                       className="w-full rounded-md border border-slate-300 bg-white py-2 pl-12 pr-3 text-right tabular-nums text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100 disabled:bg-slate-100 disabled:text-slate-400"
                                       placeholder="0.00"
                                    />
                                 </div>
                              </td>
                              <td className="border border-slate-200 px-4 py-3 text-slate-600">
                                 {levelSettings.paymentRequired ? 'Paid access' : 'Free access'}
                              </td>
                           </tr>
                        );
                     })}
                        </tbody>
                        <tfoot>
                           <tr>
                              <td colSpan={4} className="border border-slate-200 bg-slate-50 px-4 py-3 text-right">
                                 <button
                                    onClick={handleSaveAll}
                                    disabled={saving}
                                    className={`rounded-lg px-5 py-2.5 text-xs font-bold transition disabled:opacity-50 ${saved
                                       ? 'bg-emerald-600 text-white'
                                       : 'bg-primary-600 text-white hover:bg-primary-700'
                                       }`}
                                 >
                                    {saving ? (
                                       <><i className="fas fa-circle-notch animate-spin mr-2"></i>Saving...</>
                                    ) : saved ? (
                                       <><i className="fas fa-check mr-2"></i>Saved</>
                                    ) : (
                                       <><i className="fas fa-save mr-2"></i>Save changes</>
                                    )}
                                 </button>
                              </td>
                           </tr>
                        </tfoot>
                     </table>
                  </div>
               </Card>
            )}
         </PageWrapper>
      </div>
   );
};

export default MembershipPricing;
