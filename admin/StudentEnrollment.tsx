import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Navbar, Container, Card, Modal } from '../ui/Layout';
import { adminService } from '../services/adminService';
import { institutionService, Institution } from '../services/institutionService';
import { useAuth } from '../auth/AuthProvider';

const StudentEnrollment: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
    const { profile } = useAuth();
    const [institutions, setInstitutions] = useState<Institution[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    
    // Form State
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [password, setPassword] = useState('');
    const [institution, setInstitution] = useState('');
    const [level, setLevel] = useState('100');
    const [program, setProgram] = useState('');
    const [membershipStatus, setMembershipStatus] = useState<'active' | 'pending'>('active');

    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const isSuperAdmin = adminService.getEffectivePermission(profile) === 'super_admin';
    const PageWrapper = embedded ? React.Fragment : Container;
    const fieldGridClass = embedded ? 'grid grid-cols-1 gap-0 sm:grid-cols-2' : 'grid grid-cols-1 gap-6 sm:grid-cols-2';
    const fieldCellClass = embedded ? 'min-w-0 border border-slate-200 p-3' : '';
    const fieldLabelClass = `block text-[10px] font-black uppercase tracking-widest ${embedded ? 'mb-1.5 text-slate-600' : 'mb-2 ml-1 text-black'}`;
    const inputClass = embedded
        ? 'w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-100'
        : 'w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-100 text-sm font-bold focus:ring-2 focus:ring-primary-500 outline-none transition-all';

    useEffect(() => {
        const unsubInst = institutionService.subscribeToInstitutions((data) => {
            setInstitutions(data);
            setLoading(false);
        });
        return () => unsubInst();
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        
        if (!name || !email || !password || !institution || !level || !program) {
            setError('Please fill in all required fields.');
            return;
        }
        if (password.length < 6) {
            setError('Password must be at least 6 characters.');
            return;
        }

        await processEnrollment();
    };

    const processEnrollment = async () => {
        setSaving(true);
        setError('');
        setSuccess('');

        try {
            await adminService.createStudentAccount(
                email.trim(),
                password,
                name.trim(),
                phoneNumber.trim(),
                institution,
                level,
                program.trim(),
                membershipStatus
            );

            await adminService.logAction(
                profile!.uid,
                profile!.displayName,
                'MANUAL_STUDENT_ENROLLMENT',
                `Manually created student account: ${name} (${email}) for ${institution} Level ${level}. Status: ${membershipStatus}`
            );

            setSuccess(`Student account created successfully for ${email}`);
            resetForm();
        } catch (err: any) {
            setError(err.message || 'Enrollment failed. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const resetForm = () => {
        setName('');
        setEmail('');
        setPhoneNumber('');
        setPassword('');
        setInstitution('');
        setLevel('100');
        setProgram('');
        setMembershipStatus('active');
    };

    if (!isSuperAdmin) {
        return (
            <div className={embedded ? '' : 'min-h-screen bg-slate-50'}>
                {!embedded && <Navbar />}
                <PageWrapper>
                    <div className="flex flex-col items-center justify-center py-16">
                        <i className="fas fa-shield-alt text-5xl text-slate-200 mb-4"></i>
                        <h2 className="text-2xl font-black text-black">Super Admin Access Required</h2>
                        <p className="text-black mt-2">Only Super Administrators can perform manual student enrollment.</p>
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
                <div className={embedded ? 'mb-4' : 'mb-8'}>
                    {!embedded && (
                        <Link to="/admin/settings" className="text-primary-600 text-sm font-bold flex items-center mb-2 hover:translate-x-[-4px] transition-transform w-fit">
                            <i className="fas fa-arrow-left mr-2"></i> Back to Settings
                        </Link>
                    )}
                    <h1 className={embedded ? 'text-xl font-black tracking-tight text-slate-900' : 'text-3xl font-black text-black tracking-tight'}>Student Enrollment</h1>
                    {!embedded && <p className="text-black font-medium">Create and enroll students manually, bypassing public payment gates.</p>}
                </div>

                <div className={embedded ? '' : 'mx-auto max-w-3xl'}>
                    <Card className={embedded ? '!overflow-visible border border-slate-300 p-0 shadow-sm' : 'relative overflow-hidden border-none p-8 shadow-2xl shadow-slate-200/60'}>
                        {!embedded && <div className="absolute top-0 right-0 -mr-16 -mt-16 h-32 w-32 rounded-bl-[100px] bg-primary-50 opacity-50"></div>}
                        
                        <form onSubmit={handleSubmit} className={embedded ? 'relative z-10' : 'relative z-10 space-y-6'}>
                            {error && (
                                <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-xl animate-in slide-in-from-top-2">
                                    <p className="text-red-700 text-xs font-black uppercase tracking-widest">{error}</p>
                                </div>
                            )}
                            {success && (
                                <div className="bg-emerald-50 border-l-4 border-emerald-500 p-4 rounded-r-xl animate-in slide-in-from-top-2">
                                    <p className="text-emerald-700 text-xs font-black uppercase tracking-widest">{success}</p>
                                </div>
                            )}
                            {embedded && (
                                <div className="sticky top-2 z-20 mb-3 border-b border-slate-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur">
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        className="w-full rounded-lg bg-primary-600 px-4 py-3 text-xs font-black uppercase tracking-widest text-white transition hover:bg-primary-700 disabled:opacity-50"
                                    >
                                        {saving ? 'Creating Account...' : 'Create Student Account'}
                                    </button>
                                </div>
                            )}

                                    <div className={fieldGridClass}>
                                        <div className={fieldCellClass}>
                                            <label className={fieldLabelClass}>Full Name *</label>
                                            <input 
                                                type="text" 
                                                value={name} 
                                                onChange={e => setName(e.target.value)} 
                                                placeholder="e.g. John Doe" 
                                                className={inputClass}
                                                required 
                                            />
                                        </div>
                                        <div className={fieldCellClass}>
                                            <label className={fieldLabelClass}>Email Address *</label>
                                            <input 
                                                type="email" 
                                                value={email} 
                                                onChange={e => setEmail(e.target.value)} 
                                                placeholder="student@example.com" 
                                                className={inputClass}
                                                required 
                                            />
                                        </div>
                                    </div>

                                    <div className={fieldGridClass}>
                                        <div className={fieldCellClass}>
                                            <label className={fieldLabelClass}>Phone Number</label>
                                            <input 
                                                type="tel" 
                                                value={phoneNumber} 
                                                onChange={e => setPhoneNumber(e.target.value)} 
                                                placeholder="e.g. 0244123456" 
                                                className={inputClass}
                                            />
                                        </div>
                                        <div className={fieldCellClass}>
                                            <label className={fieldLabelClass}>Account Password *</label>
                                            <div className="relative">
                                                <input 
                                                    type={showPassword ? "text" : "password"} 
                                                    value={password} 
                                                    onChange={e => setPassword(e.target.value)} 
                                                    placeholder="Min 6 characters" 
                                                    className={`${inputClass} ${embedded ? 'pr-11' : 'tracking-widest'}`}
                                                    required 
                                                />
                                                <button 
                                                    type="button" 
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-black hover:text-black transition"
                                                >
                                                    <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                            {!embedded && <hr className="border-slate-50" />}

                            <div className={fieldGridClass}>
                                <div className={fieldCellClass}>
                                    <label className={fieldLabelClass}>Institution *</label>
                                    <select 
                                        value={institution} 
                                        onChange={e => setInstitution(e.target.value)} 
                                        className={inputClass}
                                        required
                                    >
                                        <option value="">Select Institution</option>
                                        {institutions.map(inst => (
                                            <option key={inst.id} value={inst.name}>{inst.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className={fieldCellClass}>
                                    <label className={fieldLabelClass}>Academic Level *</label>
                                    <select 
                                        value={level} 
                                        onChange={e => setLevel(e.target.value)} 
                                        className={inputClass}
                                        required
                                    >
                                        <option value="100">Level 100</option>
                                        <option value="200">Level 200</option>
                                        <option value="300">Level 300</option>
                                        <option value="Candidate">Candidate</option>
                                    </select>
                                </div>
                            </div>

                            <div className={embedded ? 'border border-slate-200 p-3' : ''}>
                                <label className={fieldLabelClass}>Academic Program *</label>
                                <select 
                                    value={program} 
                                    onChange={e => setProgram(e.target.value)} 
                                    className={inputClass}
                                    required
                                >
                                    <option value="">Select Program</option>
                                    <option value="RCN">RCN</option>
                                    <option value="RGN">RGN</option>
                                    <option value="RMN">RMN</option>
                                    <option value="RPHN">RPHN</option>
                                </select>
                            </div>

                            <div className={embedded ? 'border border-slate-200 bg-slate-50 p-3' : 'rounded-2xl border border-slate-100 bg-slate-50 p-6'}>
                                <label className={`${fieldLabelClass} ${embedded ? 'mb-2' : 'mb-4 text-black'}`}>Enrollment Status Override</label>
                                <div className="flex gap-4">
                                    <button
                                        type="button"
                                        onClick={() => setMembershipStatus('active')}
                                        className={`flex-1 ${embedded ? 'rounded-md py-2.5' : 'rounded-xl py-4'} text-xs font-black uppercase tracking-widest transition-all ${membershipStatus === 'active'
                                            ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-100' 
                                            : 'bg-white text-black border border-slate-200 hover:border-emerald-200 hover:text-emerald-600'
                                        }`}
                                    >
                                        <i className="fas fa-check-circle mr-2"></i> Mark as Paid
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setMembershipStatus('pending')}
                                        className={`flex-1 ${embedded ? 'rounded-md py-2.5' : 'rounded-xl py-4'} text-xs font-black uppercase tracking-widest transition-all ${membershipStatus === 'pending'
                                            ? 'bg-amber-500 text-white shadow-lg shadow-amber-100' 
                                            : 'bg-white text-black border border-slate-200 hover:border-amber-200 hover:text-amber-500'
                                        }`}
                                    >
                                        <i className="fas fa-clock mr-2"></i> Mark as Unpaid
                                    </button>
                                </div>
                            </div>

                            {!embedded && (
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="w-full rounded-xl bg-primary-600 py-4 text-xs font-black uppercase tracking-widest text-white shadow-xl shadow-primary-100 transition-all hover:bg-primary-700 active:scale-95 disabled:opacity-50"
                                >
                                    {saving ? <i className="fas fa-circle-notch animate-spin mr-2"></i> : <i className="fas fa-user-plus mr-2"></i>}
                                    {saving ? 'Processing Enrollment...' : 'Create & Enroll Student'}
                                </button>
                            )}
                        </form>
                    </Card>
                </div>
            </PageWrapper>
        </div>
    );
};

export default StudentEnrollment;
