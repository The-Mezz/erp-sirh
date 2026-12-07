import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Building2,
  FileText,
  CalendarOff,
  Clock,
  Banknote,
  Briefcase,
  GraduationCap,
  Award,
  ShieldCheck,
  LogOut,
  Sun,
  Moon,
  Monitor,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { canAccess } from '../config/access';
import { getTheme, setTheme, type ThemeChoice } from '../theme';
import { BrandMark, IconButton, useDialogFocus } from '../components/ui';

const DESKTOP = '(min-width: 1024px)';

const navGroups = [
  {
    label: null,
    items: [{ to: '/', label: 'Tableau de bord', icon: LayoutDashboard }],
  },
  {
    label: 'Organisation',
    items: [
      { to: '/departments', label: 'Départements & Postes', icon: Building2 },
      { to: '/employees', label: 'Employés', icon: Users },
      { to: '/contracts', label: 'Contrats', icon: FileText },
    ],
  },
  {
    label: 'Temps & Paie',
    items: [
      { to: '/leaves', label: 'Congés & Absences', icon: CalendarOff },
      { to: '/attendances', label: 'Présences', icon: Clock },
      { to: '/payroll', label: 'Paie & Bulletins', icon: Banknote },
    ],
  },
  {
    label: 'Talents',
    items: [
      { to: '/recruitment', label: 'Recrutement', icon: Briefcase },
      { to: '/trainings', label: 'Formations', icon: GraduationCap },
      { to: '/evaluations', label: 'Évaluations', icon: Award },
    ],
  },
  {
    label: 'Administration',
    items: [{ to: '/users', label: 'Utilisateurs & Rôles', icon: ShieldCheck }],
  },
];

const roleLabels: Record<string, string> = {
  ROLE_ADMIN: 'Administrateur',
  ROLE_HR_DIRECTOR: 'Direction RH',
  ROLE_HR_MANAGER: 'Responsable RH',
  ROLE_PAYROLL_MANAGER: 'Gestionnaire paie',
  ROLE_MANAGER: 'Manager',
  ROLE_EMPLOYEE: 'Employé',
};

const themeOptions: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Clair', icon: Sun },
  { value: 'dark', label: 'Sombre', icon: Moon },
  { value: 'system', label: 'Système', icon: Monitor },
];

export default function MainLayout() {
  const { user, logout } = useAuth();
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme());
  const [navOpen, setNavOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setNavOpen(false), [location.pathname, location.search]);

  // Below 1024px the sidebar is a drawer: a modal dialog when open, inert when closed.
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP).matches);
  useEffect(() => {
    const m = window.matchMedia(DESKTOP);
    const onChange = () => setIsDesktop(m.matches);
    m.addEventListener('change', onChange);
    return () => m.removeEventListener('change', onChange);
  }, []);
  const drawerOpen = navOpen && !isDesktop;
  const drawerRef = useDialogFocus<HTMLElement>(drawerOpen, () => setNavOpen(false));

  const role = user?.roles[0];
  const roleLabel = role ? roleLabels[role] ?? role.replace('ROLE_', '') : '';
  const initial = user?.email?.charAt(0).toUpperCase() ?? '?';

  function chooseTheme(choice: ThemeChoice) {
    setTheme(choice);
    setThemeState(choice);
  }

  return (
    <div className="h-screen flex bg-slate-50 text-slate-900">
      {navOpen && <div className="fixed inset-0 z-30 bg-black/30 lg:hidden sheet-fade" onClick={() => setNavOpen(false)} aria-hidden />}
      <aside
        ref={drawerRef}
        inert={!isDesktop && !navOpen}
        role={drawerOpen ? 'dialog' : undefined}
        aria-modal={drawerOpen || undefined}
        aria-label="Menu principal"
        className={`fixed inset-y-0 left-0 z-40 w-64 shrink-0 flex flex-col border-r border-slate-200 transition-transform duration-200 lg:static lg:translate-x-0 ${navOpen ? 'translate-x-0' : '-translate-x-full'}`}
        style={{ background: 'var(--sidebar)' }}
      >
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-200">
          <BrandMark className="w-8 h-8 text-indigo-800" />
          <div className="leading-tight">
            <div className="text-sm font-semibold text-slate-900">ERP · SIRH</div>
            <div className="text-xs text-slate-500">Ressources humaines</div>
          </div>
          <div className="ml-auto -mr-2 lg:hidden">
            <IconButton icon={X} label="Fermer le menu" onClick={() => setNavOpen(false)} data-close />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {navGroups.map((group) => {
            const items = group.items.filter((item) => canAccess(item.to, user?.roles));
            if (items.length === 0) return null;
            return (
              <div key={group.label ?? 'home'}>
                {group.label && (
                  <div className="px-3 mb-2 text-xs font-medium text-slate-400">{group.label}</div>
                )}
                <div className="space-y-0.5">
                  {items.map(({ to, label, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={to === '/'}
                      className={({ isActive }) =>
                        `flex items-center gap-3 h-9 pointer-coarse:h-11 px-3 rounded-lg text-sm ${
                          isActive
                            ? 'bg-indigo-50 text-indigo-700 font-medium'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">{label}</span>
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-3">
          <div
            role="radiogroup"
            aria-label="Thème"
            className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100"
          >
            {themeOptions.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={theme === value}
                onClick={() => chooseTheme(value)}
                className={`h-7 pointer-coarse:h-11 rounded-md flex items-center justify-center gap-1.5 text-xs cursor-pointer ${
                  theme === value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 px-2">
            <span className="w-8 h-8 shrink-0 rounded-full bg-slate-200 text-slate-700 grid place-items-center text-sm font-medium">
              {initial}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="text-sm text-slate-900 truncate" title={user?.email}>
                {user?.email}
              </div>
              <div className="text-xs text-slate-500">{roleLabel}</div>
            </div>
            <div className="shrink-0 -mr-1.5">
              <IconButton icon={LogOut} label="Se déconnecter" onClick={logout} />
            </div>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 overflow-y-auto">
        <div className="lg:hidden sticky top-0 z-20 h-14 px-4 flex items-center gap-3 border-b border-slate-200 bg-slate-50">
          <div className="-ml-2">
            <IconButton icon={Menu} size="lg" label="Ouvrir le menu" onClick={() => setNavOpen(true)} aria-expanded={navOpen} />
          </div>
          <BrandMark className="w-6 h-6 text-indigo-800" />
          <span className="text-sm font-semibold text-slate-900">ERP · SIRH</span>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
