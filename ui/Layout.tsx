
import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { APP_CONFIG } from '../core/config';

export const Navbar: React.FC = () => {
  const { profile, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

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

      {profile?.role === 'student' && (
        <nav className="student-bottom-nav" aria-label="Student navigation">
          <div className="student-bottom-nav-items">
            <Link
              to="/student"
              aria-current={pathname === '/student' ? 'page' : undefined}
              className={`student-bottom-nav-item ${pathname === '/student' ? 'is-active' : ''}`}
            >
              <i className="fas fa-house" aria-hidden="true"></i>
              <span>Dashboard</span>
            </Link>
            <Link
              to="/student/library"
              aria-current={pathname.startsWith('/student/library') ? 'page' : undefined}
              className={`student-bottom-nav-item ${pathname.startsWith('/student/library') ? 'is-active' : ''}`}
            >
              <i className="fas fa-book-open" aria-hidden="true"></i>
              <span>Library</span>
            </Link>
            <button type="button" disabled title="Chat is not available yet" className="student-bottom-nav-item is-disabled">
              <i className="fas fa-comments" aria-hidden="true"></i>
              <span>Chat</span>
            </button>
            <Link
              to="/student/profile"
              aria-current={pathname.startsWith('/student/profile') ? 'page' : undefined}
              className={`student-bottom-nav-item ${pathname.startsWith('/student/profile') ? 'is-active' : ''}`}
            >
              <i className="fas fa-gear" aria-hidden="true"></i>
              <span>Settings</span>
            </Link>
          </div>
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
