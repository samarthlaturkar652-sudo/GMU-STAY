import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  BedDouble,
  KeyRound,
  CreditCard,
  MessageSquareWarning,
  UserCheck,
  CalendarCheck,
  Bell,
  FileBarChart2,
  LogOut,
  Menu,
  X,
  Bot,
  GraduationCap,
  Shield,
  UtensilsCrossed,
  PackageSearch,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { ChatAssistant } from './ChatAssistant.tsx';

interface NavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const ADMIN_NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/students', label: 'Students', icon: Users },
  { to: '/rooms', label: 'Rooms', icon: BedDouble },
  { to: '/allocations', label: 'Room Allocation', icon: KeyRound },
  { to: '/fees', label: 'Fee Management', icon: CreditCard },
  { to: '/mess-menu', label: 'Mess Menu & Ratings', icon: UtensilsCrossed },
  { to: '/food-deliveries', label: 'Food Delivery Desk', icon: ShoppingBag },
  { to: '/lost-items', label: 'Lost & Found', icon: PackageSearch },
  { to: '/complaints', label: 'Complaints', icon: MessageSquareWarning },
  { to: '/visitors', label: 'Visitors', icon: UserCheck },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck },
  { to: '/notices', label: 'Notices', icon: Bell },
  { to: '/reports', label: 'Reports & CSV', icon: FileBarChart2 },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Admin Dashboard',
  '/students': 'Student Directory',
  '/rooms': 'Room Management',
  '/allocations': 'Room Allocations',
  '/fees': 'Fee Management',
  '/mess-menu': 'Mess Menu & Food Ratings',
  '/food-deliveries': 'Security Food Delivery Desk',
  '/lost-items': 'Lost & Found Register',
  '/complaints': 'Complaint Desk',
  '/visitors': 'Visitor Register',
  '/attendance': 'Attendance Logs',
  '/notices': 'Hostel Notices',
  '/reports': 'Reports & Exports',
  '/student-portal': 'Student Resident Portal',
};

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, portalView, setPortalView, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [avatarErr, setAvatarErr] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isAdminUser = profile?.role === 'ADMIN';
  const showingAdminNav = isAdminUser && portalView === 'ADMIN';
  const currentTitle = ROUTE_TITLES[location.pathname] || 'Hostel Operations';

  const avatarSrc = showingAdminNav
    ? '/src/assets/images/avatar_admin_warden_1796825821432.jpg'
    : '/src/assets/images/avatar_student_resident_1796825821945.jpg';

  const handleTogglePortal = () => {
    if (!isAdminUser) return;
    if (portalView === 'ADMIN') {
      setPortalView('STUDENT');
      navigate('/student-portal');
    } else {
      setPortalView('ADMIN');
      navigate('/');
    }
    setSidebarOpen(false);
  };

  const handleSignOut = async () => {
    await logout();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F1D3A] text-slate-200 select-none">
      {/* Brand */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#5A181F] ring-1 ring-amber-300/45 shrink-0">
            <img
              src="/assets/aistudio/image_7c0c318b.png"
              alt="GM University Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <span className="block text-sm font-bold text-white font-display tracking-tight whitespace-nowrap truncate leading-tight">
              GMU Stay
            </span>
            <span className="block text-[11px] text-amber-200/80 whitespace-nowrap truncate">
              GM University
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden text-slate-300 hover:text-white p-1"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {showingAdminNav ? (
          ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })
        ) : (
          <NavLink
            to="/student-portal"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`
            }
          >
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span>Student Portal</span>
          </NavLink>
        )}

        {isAdminUser && (
          <div className="pt-4 mt-4 border-t border-white/10">
            <button
              type="button"
              onClick={handleTogglePortal}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-white/8 hover:text-white transition-colors whitespace-nowrap"
            >
              {showingAdminNav ? (
                <>
                  <GraduationCap className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>Preview Student Portal</span>
                </>
              ) : (
                <>
                  <Shield className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>Return to Admin Desk</span>
                </>
              )}
            </button>
          </div>
        )}
      </nav>

      {/* Profile Footer */}
      <div className="p-4 border-t border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          {!avatarErr ? (
            <img
              src={avatarSrc}
              alt={profile?.fullName || 'User avatar'}
              referrerPolicy="no-referrer"
              onError={() => setAvatarErr(true)}
              className="w-9 h-9 rounded-lg object-cover border border-white/15 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-slate-700 flex items-center justify-center text-xs font-semibold text-white shrink-0">
              {(profile?.fullName || 'U').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white truncate">{profile?.fullName}</p>
            <p className="text-xs text-slate-400 truncate">
              {profile?.role === 'ADMIN' ? 'Hostel Administrator' : 'Student Resident'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            aria-label="Sign Out"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {showingAdminNav ? 'GMU Stay Admin' : 'GMU Stay Portal'}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-medium text-slate-900 truncate">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Bot className="w-4 h-4 text-emerald-700" />
              <span>Hostel Assistant</span>
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Multi-turn Gemini Assistant Drawer */}
      <ChatAssistant open={chatOpen} onClose={() => setChatOpen(false)} />
    </div>
  );
};
