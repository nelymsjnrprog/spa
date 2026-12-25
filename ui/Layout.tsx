
import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { APP_CONFIG } from '../core/config';

export const Navbar: React.FC = () => {
  const { profile, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  const isStudent = profile?.role === 'student';
  const querySection = new URLSearchParams(location.search).get('section');
  const activeSection = querySection || (
    pathname.startsWith('/student/library') ? 'library' :
      pathname.startsWith('/student/profile') ? 'settings' :
        pathname.startsWith('/student/quiz') ? 'quizzes' : 'feed'
  );
  const [notificationCount, setNotificationCount] = React.useState(0);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [desktopMenuOpen, setDesktopMenuOpen] = React.useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const desktopMenuRef = React.useRef<HTMLDivElement>(null);
  const desktopMenuButtonRef = React.useRef<HTMLButtonElement>(null);
  const searchValue = new URLSearchParams(location.search).get('q') || '';

  const updateSearch = (value: string) => {
    const params = new URLSearchParams({ section: 'search' });
    if (value) params.set('q', value);
    navigate(`/student?${params.toString()}`, { replace: true });
  };

  const openSearch = () => {
    if (!pathname.startsWith('/student') || pathname !== '/student') {
      navigate(`/student?section=search${searchValue ? `&q=${encodeURIComponent(searchValue)}` : ''}`);
    } else if (activeSection !== 'search') {
      navigate(`/student?section=search${searchValue ? `&q=${encodeURIComponent(searchValue)}` : ''}`);
    }
    setSearchOpen(open => !open);
  };

  React.useEffect(() => {
    if (!profile?.uid || !isStudent) return;

    const storageKey = `smartprep_quiz_unread_${profile.uid}`;
    const updateCount = () => {
      try {
        const unreadIds = JSON.parse(localStorage.getItem(storageKey) || '[]');
        setNotificationCount(Array.isArray(unreadIds) ? unreadIds.length : 0);
      } catch {
        setNotificationCount(0);
      }
    };

    updateCount();
    window.addEventListener('smartprep-quiz-notifications', updateCount);
    window.addEventListener('storage', updateCount);
    return () => {
      window.removeEventListener('smartprep-quiz-notifications', updateCount);
      window.removeEventListener('storage', updateCount);
    };
  }, [profile?.uid, isStudent]);

  React.useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  React.useEffect(() => {
    if (!desktopMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !desktopMenuRef.current?.contains(event.target)) {
        setDesktopMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDesktopMenuOpen(false);
        desktopMenuButtonRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [desktopMenuOpen]);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  return (
    <>
      {isStudent ? (
        <>
          <header className="student-header safe-pt">
            <div className="student-header-inner">
              <div className="student-desktop-menu-wrap" ref={desktopMenuRef}>
                <button
                  ref={desktopMenuButtonRef}
                  type="button"
                  className="student-desktop-menu-button"
                  aria-label="Open menu"
                  aria-expanded={desktopMenuOpen}
                  aria-controls="student-desktop-menu-popup"
                  onClick={() => setDesktopMenuOpen(open => !open)}
                >
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="3" />
                    <path d="M9 4v16" />
                  </svg>
                  {notificationCount > 0 && <span className="student-menu-unread-dot" aria-hidden="true" />}
                </button>
                {desktopMenuOpen && (
                  <nav id="student-desktop-menu-popup" className="student-desktop-menu-popup" aria-label="Student menu">
                    {[
                      { label: 'Home', section: 'feed', to: '/student', path: 'M3 11l9-8 9 8M5 10v10h14V10' },
                      { label: 'Library', section: 'library', to: '/student/library', path: 'M5 4v16M10 4v16M14 5l5 15' },
                      { label: 'Notifications', section: 'notifications', to: '/student?section=notifications', path: 'M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4' },
                      { label: 'Chat', section: 'chat', to: '/student?section=chat', path: 'M4 5h16v11H9l-5 4z' },
                    ].map(item => (
                      <Link
                        key={item.section}
                        to={item.to}
                        onClick={() => setDesktopMenuOpen(false)}
                        aria-current={activeSection === item.section ? 'page' : undefined}
                        className={`student-desktop-menu-item ${activeSection === item.section ? 'is-active' : ''}`}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.path} /></svg>
                        <span>{item.label}</span>
                        {item.section === 'notifications' && notificationCount > 0 && (
                          <span className="student-desktop-menu-count" aria-label={`${notificationCount} unread notifications`}>
                            {notificationCount > 9 ? '9+' : notificationCount}
                          </span>
                        )}
                      </Link>
                    ))}
                  </nav>
                )}
              </div>
              <Link to="/dispatch" className="student-brand">SMARTPREPACA</Link>
              <label className="student-header-search">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5" /></svg>
                <input
                  type="search"
                  value={searchValue}
                  onFocus={() => updateSearch(searchValue)}
                  onChange={event => updateSearch(event.target.value)}
                  placeholder="Search quizzes"
                  aria-label="Search published quizzes"
                />
              </label>
              <div className="student-header-actions">
                <Link
                  to="/student/profile"
                  className="student-profile-button"
                  aria-label="Profile and settings"
                  title="Profile and settings"
                  onClick={() => setSearchOpen(false)}
                >
                  {profile?.displayName?.charAt(0) || <i className="fas fa-user" aria-hidden="true"></i>}
                </Link>
                <button
                  onClick={() => { setSearchOpen(false); void handleLogout(); }}
                  className="student-logout-button"
                  aria-label="Log out"
                  title="Log out"
                >
                  <i className="fas fa-sign-out-alt" aria-hidden="true"></i>
                </button>
              </div>
            </div>
          </header>

          <nav className="student-section-tabs" aria-label="Sections">
            {[
              { label: 'Home', section: 'feed', to: '/student' },
              { label: 'Join live', section: 'live', to: '/student?section=live' },
              { label: 'Courses', section: 'courses', to: '/student?section=courses' },
              { label: 'Library', section: 'library', to: '/student/library' },
              { label: 'Quizzes', section: 'quizzes', to: '/student?section=quizzes' },
            ].map(item => (
              <Link
                key={item.section}
                to={item.to}
                onClick={() => setSearchOpen(false)}
                aria-current={activeSection === item.section ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          {searchOpen && (
            <div className="student-floating-search" role="search">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5" /></svg>
              <input
                ref={searchInputRef}
                type="search"
                value={searchValue}
                onChange={event => updateSearch(event.target.value)}
                placeholder="Search quizzes"
                aria-label="Search published quizzes"
              />
              <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search">×</button>
            </div>
          )}
        </>
      ) : (
        <nav className="bg-white border-b border-slate-200 sticky top-0 z-50 safe-pt">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between h-14 sm:h-16">
              <div className="flex items-center space-x-2 min-w-0">
                <Link to="/dispatch" className="flex items-center min-w-0">
                  <span className="text-sm font-black uppercase tracking-[0.2em] text-slate-900">{APP_CONFIG.name}</span>
                </Link>
              </div>
              <div className="flex items-center space-x-2 sm:space-x-4 shrink-0 min-w-0">
                <button
                  onClick={handleLogout}
                  className="p-2.5 text-slate-600 hover:text-red-600 transition-colors active:scale-95"
                  title="Logout"
                >
                  <i className="fas fa-sign-out-alt text-lg sm:text-xl"></i>
                </button>
              </div>
            </div>
          </div>
        </nav>
      )}

      {profile?.role === 'admin' && (
        <nav className="admin-bottom-nav" aria-label="Admin navigation">
          <div className="admin-bottom-nav-items">
            {[
              { label: 'Dashboard', icon: 'fa-house', to: '/admin', active: pathname === '/admin' },
              { label: 'Library', icon: 'fa-book-open', to: '/admin/library', active: pathname.startsWith('/admin/library') },
              { label: 'Finances', icon: 'fa-wallet', to: '/admin/payments', active: pathname.startsWith('/admin/payments') || pathname.startsWith('/admin/renewals') },
              { label: 'Settings', icon: 'fa-gear', to: '/admin/settings', active: pathname.startsWith('/admin/settings') },
            ].map((item) => (
              <Link
                key={item.label}
                to={item.to}
                aria-current={item.active ? 'page' : undefined}
                className={`admin-bottom-nav-item ${item.active ? 'is-active' : ''}`}
              >
                <i className={`fas ${item.icon}`} aria-hidden="true"></i>
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
        </nav>
      )}

      {isStudent && (
        <nav className="student-main-menu" aria-label="Main menu">
          {[
            { label: 'Home', section: 'feed', to: '/student', path: 'M3 11l9-8 9 8M5 10v10h14V10' },
            { label: 'Search', section: 'search', path: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5' },
            { label: 'Library', section: 'library', to: '/student/library', path: 'M5 4v16M10 4v16M14 5l5 15' },
            { label: 'Notifications', section: 'notifications', to: '/student?section=notifications', path: 'M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4' },
            { label: 'Chat', section: 'chat', to: '/student?section=chat', path: 'M4 5h16v11H9l-5 4z' },
          ].map(item => (
            item.section === 'search' ? (
              <button
                key={item.section}
                type="button"
                onClick={openSearch}
                aria-label="Search"
                aria-current={activeSection === 'search' ? 'page' : undefined}
                className={`student-main-menu-item ${activeSection === 'search' ? 'is-active' : ''}`}
                data-section={item.section}
              >
                <span className="student-main-menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.path} /></svg></span>
                <span>{item.label}</span>
              </button>
            ) : (
              <Link
                key={item.section}
                to={item.to || '/student'}
                onClick={() => setSearchOpen(false)}
                aria-label={item.label}
                aria-current={activeSection === item.section ? 'page' : undefined}
                className={`student-main-menu-item ${activeSection === item.section ? 'is-active' : ''}`}
                data-section={item.section}
              >
                <span className="student-main-menu-icon">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.path} /></svg>
                  {item.section === 'notifications' && notificationCount > 0 && (
                    <span className="student-notification-count">{notificationCount > 9 ? '9+' : notificationCount}</span>
                  )}
                </span>
                <span>{item.label}</span>
              </Link>
            )
          ))}
        </nav>
      )}

    </>
  );
};

export const Container: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const { profile } = useAuth();
  const isAdminPage = pathname === '/admin' || pathname.startsWith('/admin/');
  const isStudentPage = profile?.role === 'student';

  return (
    <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 safe-pb-container ${isAdminPage ? 'admin-screen-container' : ''} ${isStudentPage ? 'student-screen-container' : ''}`}>
      {children}
    </div>
  );
};

export const Card: React.FC<{ children: React.ReactNode; className?: string; id?: string; variant?: 'default' | 'glass' } & React.HTMLAttributes<HTMLDivElement>> = ({ children, className = '', variant = 'default', ...rest }) => (
  <div className={`${variant === 'glass' ? 'glass-card' : 'bg-white'} rounded-xl shadow-sm border border-slate-200 overflow-hidden ${className}`} {...rest}>
    {children}
  </div>
);

export const Modal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  variant?: 'danger' | 'info' | 'success';
}> = ({ isOpen, onClose, title, children, footer, variant = 'info' }) => {
  if (!isOpen) return null;

  const icons = {
    danger: 'fa-exclamation-triangle text-red-600 bg-red-50',
    info: 'fa-info-circle text-primary-600 bg-primary-50',
    success: 'fa-check-circle text-emerald-600 bg-emerald-50'
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}></div>
      <Card className="relative w-full max-w-md p-8 border-none shadow-2xl bg-white rounded-[2rem] animate-in zoom-in-95 duration-200">
        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-2xl mb-6 mx-auto shadow-inner ${icons[variant]}`}>
          <i className={`fas ${icons[variant].split(' ')[0]}`}></i>
        </div>
        <h3 className="text-xl font-black text-black text-center mb-2 uppercase tracking-tight">{title}</h3>
        <div className="text-black text-center text-sm mb-8 leading-relaxed">
          {children}
        </div>
        {footer && <div className="flex gap-3">{footer}</div>}
      </Card>
    </div>
  );
};
