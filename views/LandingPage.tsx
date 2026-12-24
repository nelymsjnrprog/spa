import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import AuthSlidePanel from './AuthSlidePanel';

const StudentQuizDemo: React.FC<{ activeScene: number }> = ({ activeScene }) => {
  return (
    <div className="absolute inset-0">
      {/* Scene 1: Start an examination */}
      <div className={`absolute inset-0 flex items-center justify-center p-4 sm:p-6 transition-all duration-700 ${activeScene === 0 ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0'}`}>
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                <i className="fas fa-book-open" aria-hidden="true"></i>
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900">Quiz dashboard</p>
                <p className="text-[10px] font-semibold text-slate-500">Available examination</p>
              </div>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-slate-500">Step 1 of 3</span>
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 sm:p-4">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-primary-600">Medical Surgical Nursing</p>
            <h3 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">Respiratory System</h3>
            <p className="text-xs font-medium text-slate-500">Practice examination</p>
            <div className="mt-3 grid grid-cols-2 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white py-2.5">
              <div className="text-center">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Time Limit</p>
                <p className="mt-0.5 text-sm font-black text-slate-900">30 minutes</p>
              </div>
              <div className="text-center">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Questions</p>
                <p className="mt-0.5 text-sm font-black text-slate-900">20</p>
              </div>
            </div>
          </div>

          <button type="button" className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-primary-600 py-3 text-sm font-bold text-white shadow-md shadow-primary-100">
            Begin Examination
            <i className="fas fa-arrow-right text-xs" aria-hidden="true"></i>
          </button>
        </div>
      </div>

      {/* Scene 2: Answer questions and track progress */}
      <div className={`absolute inset-0 flex items-center justify-center p-3 sm:p-5 transition-all duration-700 ${activeScene === 1 ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0'}`}>
        <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-3 shadow-xl sm:p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-black uppercase tracking-wider text-primary-600">Medical Surgical Nursing</p>
              <p className="text-xs font-bold text-slate-900">Respiratory System</p>
            </div>
            <div className="shrink-0 rounded-lg bg-slate-50 px-2.5 py-1.5 text-right">
              <p className="text-[8px] font-black uppercase tracking-wide text-slate-400">Time Remaining</p>
              <p className="font-mono text-sm font-black text-slate-900">24:12</p>
            </div>
          </div>

          <div className="mb-2.5">
            <div className="mb-1 flex justify-between text-[9px] font-bold text-slate-500">
              <span>Progress</span>
              <span>7 / 20 answered</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full w-[35%] rounded-full bg-primary-600"></div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 p-2.5 sm:p-3">
            <p className="mb-1 text-[9px] font-black uppercase tracking-wider text-primary-600">Question 8 of 20</p>
            <p className="text-xs font-bold leading-snug text-slate-900 sm:text-sm">What should you do before patient care to reduce infection risk?</p>
            <div className="mt-2 space-y-1">
              {[
                'Perform hand hygiene',
                'Reuse gloves between patients',
                'Skip hand hygiene when wearing gloves',
                'Share equipment without cleaning it',
              ].map((option, index) => (
                <div
                  key={option}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[10px] font-semibold sm:text-xs ${
                    index === 0 ? 'border-primary-500 bg-primary-50 text-primary-800' : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[9px] font-black ${
                    index === 0 ? 'border-primary-600 bg-white text-primary-700' : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}>
                    {String.fromCharCode(65 + index)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{option}</span>
                  {index === 0 && <i className="fas fa-check text-[9px] text-primary-600" aria-hidden="true"></i>}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between">
            <button type="button" className="rounded-lg border border-slate-200 px-3 py-1.5 text-[9px] font-black uppercase tracking-wide text-slate-500">Previous</button>
            <span className="text-[9px] font-bold text-slate-400">Question 8 of 20</span>
            <button type="button" className="rounded-lg bg-primary-600 px-3 py-1.5 text-[9px] font-black uppercase tracking-wide text-white">Next →</button>
          </div>
        </div>
      </div>

      {/* Scene 3: Review and submit answers */}
      <div className={`absolute inset-0 flex items-center justify-center p-4 sm:p-6 transition-all duration-700 ${activeScene === 2 ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0'}`}>
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:p-5">
          <div className="mb-3 text-center">
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-emerald-700">Step 3 of 3</span>
            <h3 className="mt-2 text-lg font-extrabold text-slate-900">Review Summary</h3>
            <p className="text-xs font-medium text-slate-500">Check your responses before final submission.</p>
          </div>

          <div className="mb-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-slate-50 p-3 text-center">
              <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">Completion</p>
              <p className="mt-1 text-xl font-black text-slate-900">18 / 20</p>
              <p className="text-[10px] font-semibold text-slate-500">questions answered</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-center">
              <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">Time Remaining</p>
              <p className="mt-1 font-mono text-xl font-black text-slate-900">09:14</p>
              <p className="text-[10px] font-semibold text-slate-500">until auto-submit</p>
            </div>
          </div>

          <div className="flex gap-2">
            <button type="button" className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-[9px] font-black uppercase tracking-wide text-slate-600">Go Back &amp; Review</button>
            <button type="button" className="flex-1 rounded-xl bg-emerald-600 px-3 py-2.5 text-[9px] font-black uppercase tracking-wide text-white">Submit</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, loading: authLoading } = useAuth();
  const [activeScene, setActiveScene] = useState(0);
  const heroRef = useRef<HTMLElement | null>(null);
  
  // Auth Panel State
  const [isAuthOpen, setIsAuthOpen] = useState(pathname === '/login');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');

  useEffect(() => {
    const adsenseScript = document.createElement('script');
    adsenseScript.async = true;
    adsenseScript.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2203519194902315';
    adsenseScript.crossOrigin = 'anonymous';
    document.head.appendChild(adsenseScript);

    return () => adsenseScript.remove();
  }, []);

  // Body Scroll Lock
  useEffect(() => {
    if (isAuthOpen) {
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'auto';
      document.documentElement.style.overflow = 'auto';
    }

    // Ensure scrolling is restored when leaving the page or component unmounts
    return () => {
      document.body.style.overflow = 'auto';
      document.documentElement.style.overflow = 'auto';
    };
  }, [isAuthOpen]);

  const openAuth = (mode: 'login' | 'signup') => {
    setAuthMode(mode);
    setIsAuthOpen(true);
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveScene((prev) => (prev + 1) % 3);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      hero.style.position = 'relative';
      return;
    }

    const pinHero = () => {
      hero.style.top = `${Math.min(0, window.innerHeight - hero.offsetHeight)}px`;
    };
    const updateHeroProgress = () => {
      const progress = Math.min(1, window.scrollY / (hero.offsetHeight * 0.75));
      hero.style.setProperty('--p', progress.toFixed(3));
      hero.style.setProperty('--art-y', `${progress * 70}px`);
      hero.style.setProperty('--art-scale', `${1 + progress * 0.08}`);
      hero.style.setProperty('--art-opacity', `${1 - progress * 0.75}`);
      hero.style.setProperty('--actions-opacity', `${Math.max(0, 1 - progress * 1.3)}`);
    };

    window.addEventListener('resize', pinHero);
    window.addEventListener('scroll', updateHeroProgress, { passive: true });
    pinHero();
    updateHeroProgress();

    let observer: IntersectionObserver | undefined;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            observer?.unobserve(entry.target);
          }
        });
      }, { threshold: 0.15 });

      document.querySelectorAll('.reveal-on-scroll').forEach((element) => {
        element.classList.add('rv');
        observer?.observe(element);
      });
    }

    return () => {
      window.removeEventListener('resize', pinHero);
      window.removeEventListener('scroll', updateHeroProgress);
      observer?.disconnect();
    };
  }, []);

  return (
    <div className="landing-page min-h-screen font-['Inter']">
      {/* Navigation */}
      <nav className="landing-header">
        {/* Left: Logo */}
        <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate('/')}>
          <span>SMARTPREPACA</span>
        </div>

      </nav>

      {/* Hero Section */}
      <section ref={heroRef} className="landing-hero relative isolate overflow-hidden px-6">
        <svg
          className="landing-hero-art"
          viewBox="0 0 360 580"
          role="presentation"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id="s" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="580">
              <stop offset="0" stopColor="#021207" />
              <stop offset=".7" stopColor="#03190a" />
              <stop offset="1" stopColor="#06280f" stopOpacity=".5" />
            </linearGradient>
            <filter id="b" x="-40%" y="-20%" width="180%" height="140%">
              <feGaussianBlur stdDeviation="16" />
            </filter>
            <g id="fig">
              <path d="M152 190L144 214C124 218 104 224 97 242C92 256 88 276 84 296L93 301C88 332 87 362 83 392C78 412 78 428 86 433C94 436 98 426 95 413C99 382 105 344 112 301L118 266C119 302 131 330 130 358C128 390 112 414 112 446C110 490 116 530 114 580H254C250 530 254 486 249 446C245 414 232 390 232 358C232 326 242 300 244 264L253 301C260 340 265 382 271 413C268 426 272 436 280 433C288 428 287 412 282 392C278 362 277 332 272 301L282 296C277 272 273 250 266 237C258 224 240 219 222 213C212 208 206 202 205 194V168C209 172 217 175 224 174C233 173 237 167 236 158C240 156 240 153 237 150C241 148 242 145 239 142C244 141 249 139 247 134C243 127 238 120 239 113C241 100 239 90 232 82C222 70 206 66 190 69C166 73 154 92 152 118Z" />
              <path d="M196 69C166 68 148 86 145 116C142 146 146 172 138 200C131 226 122 254 126 292L133 281L137 298L145 283L152 296L158 278L167 286C163 256 171 228 182 204C190 182 192 156 190 132C196 112 206 92 222 80C214 73 206 69 196 69Z" />
            </g>
          </defs>
          <use href="#fig" fill="#8ef09a" opacity=".45" filter="url(#b)" transform="translate(-12 -4)" />
          <use href="#fig" fill="url(#s)" />
        </svg>
        <div className="landing-hero-content">
          <h1 className="sr-only">SmartPrepAca – Online Exam Preparation</h1>
          <div className="landing-hero-actions">
            {authLoading ? (
              <span className="sr-only">Loading account</span>
            ) : user ? (
              <button
                type="button"
                onClick={() => navigate('/dispatch')}
                className="landing-auth-tab landing-auth-tab--active"
              >
                Go to Dashboard
              </button>
            ) : (
              <div className="landing-auth-tabs" role="group" aria-label="Account access">
                <button
                  type="button"
                  aria-pressed="true"
                  onClick={() => openAuth('signup')}
                  className="landing-auth-tab landing-auth-tab--active"
                >
                  Register
                </button>
                <button
                  type="button"
                  aria-pressed="false"
                  onClick={() => openAuth('login')}
                  className="landing-auth-tab"
                >
                  Login
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="next">
        <div className="peek reveal-on-scroll">
          <div className="peek-intro">
            <svg className="landing-down-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
            <h3>See how it works</h3>
            <a className="pill" href="#how">Show me</a>
          </div>
          <div className="demo-window">
            <div className="demo-window-header" aria-hidden="true">
              <span></span><span></span><span></span>
              <div></div>
            </div>
            <div className="demo-window-scenes">
              <StudentQuizDemo activeScene={activeScene} />
            </div>
          </div>
          <div className="demo-indicators" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className={activeScene === i ? 'is-active' : ''}></span>
            ))}
          </div>
        </div>

        <section id="features">
          <h2 className="reveal-on-scroll">Preparation that answers back</h2>
          <div className="rail reveal-on-scroll">
            <article className="card g">
              <svg viewBox="0 0 200 150" aria-hidden="true" fill="none" stroke="#8ef09a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="50" y="20" width="100" height="115" rx="14" />
                <path d="M70 55l8 8 14-16M105 58h26M70 95l8 8 14-16M105 98h26" />
              </svg>
              <div><h3>Prepare for exams</h3><p>Practise with quizzes and see how ready you are.</p></div>
            </article>
            <article className="card">
              <svg viewBox="0 0 200 150" aria-hidden="true" fill="none" stroke="#8ef09a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M45 30h110a12 12 0 0 1 12 12v50a12 12 0 0 1-12 12H95l-30 26v-26H45a12 12 0 0 1-12-12V42a12 12 0 0 1 12-12z" />
                <path d="M65 58h70M65 78h45" />
              </svg>
              <div><h3>Engage with content</h3><p>Learn by answering, not just reading.</p></div>
            </article>
            <article className="card g">
              <svg viewBox="0 0 200 150" aria-hidden="true" fill="none" stroke="#8ef09a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M35 20v110h135M55 105l32-30 27 18 46-55M135 38h25v25" />
              </svg>
              <div><h3>Track your progress</h3><p>See where you are improving and what to focus on next.</p></div>
            </article>
          </div>
        </section>

        <section id="how">
          <h2 className="reveal-on-scroll">How it works</h2>
          <ol className="reveal-on-scroll">
            <li>Create your account</li>
            <li>Take a quiz</li>
            <li>Review your results</li>
          </ol>
        </section>

        <section>
          <h2 className="reveal-on-scroll">Questions</h2>
          <details className="reveal-on-scroll">
            <summary>Who is SmartPrepAca for?</summary>
            <p>Anyone preparing for an exam or building an assessment.</p>
          </details>
          <details className="reveal-on-scroll">
            <summary>Can I use it on my phone?</summary>
            <p>Yes. It works in your phone’s browser.</p>
          </details>
          <details className="reveal-on-scroll">
            <summary>How do I start?</summary>
            <p>Tap Register to create your account and begin.</p>
          </details>
        </section>

        <div className="end reveal-on-scroll">
          <h2>Ready when you are</h2>
          {!authLoading && (
            <button
              type="button"
              onClick={() => user ? navigate('/dispatch') : openAuth('signup')}
              className="landing-register-button"
            >
              {user ? 'Go to Dashboard' : 'Register'}
            </button>
          )}
        </div>

        <footer className="landing-footer">
          <p>© 2026 SmartPrepAca. All rights reserved.</p>
        </footer>
      </div>
      {/* Auth Slide Panel */}
      <AuthSlidePanel
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        initialMode={authMode}
      />
    </div>
  );
};
export default LandingPage;
