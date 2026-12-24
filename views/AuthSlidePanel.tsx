import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../auth/authService';
import { useAuth } from '../auth/AuthProvider';
import { APP_CONFIG, ALLOWED_EMAIL_DOMAINS } from '../core/config';
import { institutionService, Institution } from '../services/institutionService';

interface AuthSlidePanelProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode: 'login' | 'signup';
  quizCode?: string; // legacy prop, kept for backward compat
  initialLevel?: string;
}

const AuthSlidePanel: React.FC<AuthSlidePanelProps> = ({ isOpen, onClose, initialMode, quizCode: _quizCode, initialLevel }) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [institution, setInstitution] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [level, setLevel] = useState('');
  const [program, setProgram] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    setMode(initialMode);
    setError('');
    setShowPassword(false);
    if (initialLevel) {
      setLevel(initialLevel);
    }
  }, [initialMode, isOpen, initialLevel]);

  useEffect(() => {
    if (isOpen) {
      return institutionService.subscribeToInstitutions(setInstitutions);
    }
  }, [isOpen]);

  const handlePhoneNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value.replace(/\D/g, '');
    if (value.startsWith('0')) value = value.substring(1);
    if (value.length > 9) value = value.substring(0, 9);
    setPhoneNumber(value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'signup') {
        // Validation for all fields
        if (displayName.trim().split(/\s+/).length < 2) {
            setError("Please provide your full name (First and Last name).");
            return;
        }
        if (phoneNumber.length < 9) {
            setError("Please enter a valid 9-digit phone number.");
            return;
        }
        if (!institution || !level || !program) {
            setError("Please select your institution, level, and program.");
            return;
        }
        if (password.length < 6) {
            setError("Password must be at least 6 characters long.");
            return;
        }
        const emailDomain = email.split('@')[1]?.toLowerCase();
        if (!ALLOWED_EMAIL_DOMAINS.includes(emailDomain)) {
            setError("Please use a standard email provider.");
            return;
        }

    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const formattedPhone = '+233' + phoneNumber;
        await authService.signup(email, password, displayName, institution, formattedPhone, level, program, 'student');
      } else if (mode === 'login') {
        await authService.login(email, password);
      } else if (mode === 'forgot') {
        await authService.sendPasswordReset(email);
        setResetSent(true);
        setLoading(false);
        return;
      }

      // Lazy loading for 4 seconds after account detected
      // This keeps the button spinning while background sync happens
      await new Promise(resolve => setTimeout(resolve, 4000));

      // Check for smart redirect to quiz
      const pendingQuizId = sessionStorage.getItem('pendingQuizId');
      if (pendingQuizId) {
        sessionStorage.removeItem('pendingQuizId');
        onClose(); // Close only if jumping to quiz
        navigate(`/student/quiz/${pendingQuizId}`);
        return;
      }

      navigate('/dispatch', { replace: true });
    } catch (err: any) {
      setError(err.message);
      setLoading(false); // Important: reset loading on error
    } finally {
      // Don't setLoading(false) here because it will flicker before navigation
      // Instead, we only reset it on error or if we don't navigate
    }
  };

  return (
    <>
      
    <div className={`fixed inset-0 h-full w-full bg-white text-slate-900 z-[101] transition-all duration-700 ease-in-out transform ${isOpen ? 'translate-y-0 opacity-100' : 'translate-y-12 opacity-0 pointer-events-none'} flex flex-col overflow-y-auto safe-pt`}>
      <div className="min-h-screen w-full flex flex-col items-center py-10 px-6 sm:py-16">
        <div className="w-full max-w-md">



          <div className="mb-10">
              <div className="mb-8">
                <span className="text-sm font-black uppercase tracking-[0.2em] text-slate-900">{APP_CONFIG.name}</span>
              </div>

            <p className="text-black font-medium text-sm">
                {mode === 'login' ? 'Sign in to continue to your dashboard' : mode === 'signup' ? 'Fill in to create your academic portal' : 'We will send a recovery link to your email'}
            </p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-100 p-3 mb-6 rounded-xl animate-in fade-in slide-in-from-top-2">
              <p className="text-red-700 text-[10px] font-bold uppercase tracking-wide">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {mode === 'signup' && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                {/* Section 1: Personal Information */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                      <label className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Full Name</label>
                      <input type="text" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="John Doe" className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-4 focus:border-[#1a732a] focus:ring-0 transition-all text-sm font-medium outline-none" required />
                  </div>
                  <div className="space-y-2">
                      <label className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Phone Number</label>
                      <div className="relative">
                          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-black font-bold text-sm">+233</span>
                          <input type="tel" value={phoneNumber} onChange={handlePhoneNumberChange} placeholder="24 000 0000" className="w-full bg-white border border-slate-200 rounded-lg py-2.5 pl-14 pr-4 focus:border-[#1a732a] focus:ring-0 transition-all text-sm font-medium outline-none" required />
                      </div>
                  </div>
                </div>

                {/* Section 2: Academic Information */}
                <div className="space-y-4">
                  <div className="space-y-2">
                      <label className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Institution</label>
                      <select value={institution} onChange={e => setInstitution(e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-4 focus:border-[#1a732a] focus:ring-0 transition-all text-sm font-medium appearance-none outline-none" required>
                          <option value="">Select School</option>
                          {institutions.map(inst => <option key={inst.id} value={inst.name}>{inst.name}</option>)}
                      </select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <label className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Level</label>
                        <select value={level} onChange={e => { setLevel(e.target.value); setError(''); }} className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-4 focus:border-[#1a732a] focus:ring-0 transition-all text-sm font-medium appearance-none outline-none" required>
                            <option value="">Select Level</option>
                            <option value="100">Level 100</option>
                            <option value="200">Level 200</option>
                            <option value="300">Level 300</option>
                            <option value="Candidate">Candidate</option>
                        </select>
                    </div>
                    <div className="space-y-2">
                        <label className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Program</label>
                        <select value={program} onChange={e => setProgram(e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-4 focus:border-[#1a732a] focus:ring-0 transition-all text-sm font-medium appearance-none outline-none" required>
                            <option value="">Select Program</option>
                            <option value="RCN">RCN</option>
                            <option value="RGN">RGN</option>
                            <option value="RMN">RMN</option>
                            <option value="RPHN">RPHN</option>
                        </select>
                    </div>
                  </div>
                </div>

                {/* Section 3: Account Security */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                      <label className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Email</label>
                      <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="user@example.com" className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-4 focus:border-[#1a732a] focus:ring-0 transition-all text-sm font-medium outline-none" required />
                  </div>
                  <div className="space-y-2">
                      <label className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Password</label>
                      <div className="relative">
                          <input 
                              type={showPassword ? "text" : "password"} 
                              value={password} 
                              onChange={e => setPassword(e.target.value)} 
                              placeholder="••••••••" 
                              className="w-full bg-white border border-slate-200 rounded-lg py-2.5 pl-4 pr-10 text-slate-900 focus:border-[#1a732a] focus:ring-0 transition-all text-sm outline-none"
                              required 
                          />
                          <button
                              type="button"
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              aria-pressed={showPassword}
                              onClick={() => setShowPassword(visible => !visible)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-black hover:text-black transition"
                          >
                              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                  <path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                  <circle cx="12" cy="12" r="3" />
                                  {showPassword && <path d="m3 3 18 18" />}
                              </svg>
                          </button>
                      </div>
                  </div>
                </div>

              </div>
            )}

            {mode === 'login' && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                <div className="space-y-2">
                    <label className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Email Address</label>
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="user@example.com" className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-4 focus:border-[#1a732a] focus:ring-0 transition-all text-sm font-medium outline-none" required />
                </div>
                <div className="space-y-2">
                    <label className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Password</label>
                    <div className="relative">
                        <input 
                            type={showPassword ? "text" : "password"} 
                            value={password} 
                            onChange={e => setPassword(e.target.value)} 
                            placeholder="Enter your password" 
                            className="w-full bg-white border border-slate-200 rounded-lg py-2.5 pl-4 pr-10 text-slate-900 focus:border-[#1a732a] focus:ring-0 transition-all text-sm outline-none"
                            required 
                        />
                        <button
                            type="button"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            aria-pressed={showPassword}
                            onClick={() => setShowPassword(visible => !visible)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-black hover:text-black transition"
                        >
                            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                <circle cx="12" cy="12" r="3" />
                                {showPassword && <path d="m3 3 18 18" />}
                            </svg>
                        </button>
                    </div>
                    <div className="flex justify-end pt-0.5">
                        <button type="button" onClick={() => { setShowPassword(false); setMode('forgot'); }} className="text-xs font-bold text-[#1a732a] hover:underline">Forgot password?</button>
                    </div>
                </div>
              </div>
            )}

            {mode === 'forgot' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                    {resetSent ? (
                        <div className="bg-green-50 border border-green-100 p-8 rounded-xl text-center">
                            <div className="w-12 h-12 bg-[#1a732a] rounded-full flex items-center justify-center text-white mx-auto mb-4">
                                <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6L9 17l-5-5"/></svg>
                            </div>
                            <h3 className="text-lg font-black text-black">Email Sent!</h3>
                            <p className="text-black text-xs font-medium mt-1">Check your inbox for the reset link.</p>
                            <button type="button" onClick={() => { setShowPassword(false); setMode('login'); }} className="mt-6 text-[10px] font-black uppercase tracking-widest text-[#1a732a] underline">Back to Login</button>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <label className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Email Address</label>
                            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="user@example.com" className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-4 focus:border-[#1a732a] focus:ring-0 transition-all text-sm font-medium outline-none" required />
                        </div>
                    )}
                </div>
            )}

            <div className="flex gap-4 pt-4">
                <button 
                    type="submit" 
                    disabled={loading}
                    className="flex-1 bg-[#1a732a] text-white py-3.5 rounded-lg font-bold text-sm hover:bg-[#145920] transition-all shadow-lg active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                >
                    {loading ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    ) : (
                        <>
                            <span>{mode === 'login' ? 'Sign In' : mode === 'signup' ? 'Join Us' : 'Reset Password'}</span>
                            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                        </>
                    )}
                </button>
            </div>
          </form>

          <div className="mt-8 pt-4 text-center">
            <p className="text-xs font-medium text-black tracking-tight">
                {mode === 'login' ? "Don't have an account?" : "Already have an account?"}
                <button 
                    onClick={() => {
                        if (mode === 'login' || mode === 'forgot') setMode('signup');
                        else setMode('login');
                        setShowPassword(false);
                        setError('');
                    }} 
                    className="ml-1.5 text-[#1a732a] font-bold hover:underline"
                >
                    {mode === 'login' || mode === 'forgot' ? 'Create one →' : 'Sign in →'}
                </button>
            </p>
          </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default AuthSlidePanel;
