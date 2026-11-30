import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import { Button } from './ui';

type IconName =
  | 'home'
  | 'sales'
  | 'purchase'
  | 'expense'
  | 'wallet'
  | 'check'
  | 'sharing'
  | 'advance'
  | 'distribution'
  | 'report'
  | 'chart'
  | 'users'
  | 'orders'
  | 'menu'
  | 'share'
  | 'history'
  | 'settings'
  | 'panel-close'
  | 'panel-open'
  | 'logout';

const iconPaths: Record<IconName, string[]> = {
  home: ['M3 10.5 12 3l9 7.5', 'M5 9.5V20h14V9.5', 'M10 20v-6h4v6'],
  orders: [
    'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2',
    'M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2Z',
    'M9 12h6',
    'M9 16h4',
  ],
  menu: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  sales: ['M3 7h18l-1.5 12h-15L3 7Z', 'M8 7V5a4 4 0 0 1 8 0v2'],
  purchase: ['M4 6h16v14H4z', 'M8 6V4h8v2', 'M4 11h16'],
  expense: ['M6 3h9l4 4v14H6z', 'M15 3v5h4', 'M9 13h7', 'M9 17h5'],
  wallet: ['M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z', 'M3 7V5a2 2 0 0 1 2-2h12', 'M16 13h3'],
  check: ['M4 12.5 9 17l11-11', 'M4 5h9'],
  sharing: ['M12 3v13', 'M7 11l5 5 5-5', 'M4 20h16'],
  advance: ['M12 20V7', 'M7 12l5-5 5 5', 'M4 4h16'],
  distribution: ['M4 7h16', 'M4 12h16', 'M4 17h10', 'M17 17h3'],
  report: ['M6 3h9l4 4v14H6z', 'M15 3v5h4', 'M9 12h6', 'M9 16h6'],
  chart: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2'],
  users: ['M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2', 'M9.5 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M21 20v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  share: ['M12 3v18', 'M3 12h18', 'M6 6l12 12', 'M18 6 6 18'],
  history: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5', 'M12 7v5l4 2'],
  settings: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1 1.55V21h-4v-.1a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3v-4h.1a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06a1.7 1.7 0 0 0 1.88.34H9a1.7 1.7 0 0 0 1-1.55V3h4v.1a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06a1.7 1.7 0 0 0-.34 1.88V9a1.7 1.7 0 0 0 1.55 1H21v4h-.1a1.7 1.7 0 0 0-1.5 1Z'],
  'panel-close': ['M3 5h18v14H3z', 'M9 5v14', 'm15 10-2 2 2 2'],
  'panel-open': ['M3 5h18v14H3z', 'M9 5v14', 'm13 10 2 2-2 2'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9'],
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5 shrink-0"
      aria-hidden="true"
    >
      {iconPaths[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

const navGroups: { label: string; items: NavItem[] }[] = [
  { label: 'Overview', items: [{ to: '/', label: 'Dashboard', icon: 'home' }] },
  {
    label: 'Operations',
    items: [
      { to: '/orders', label: 'Customer Orders', icon: 'orders' },
      { to: '/menu', label: 'Menu & Products', icon: 'menu' },
      { to: '/sales', label: 'Sales', icon: 'sales' },
      { to: '/purchases', label: 'Purchases', icon: 'purchase' },
      { to: '/expenses', label: 'Expenses', icon: 'expense' },
      { to: '/cash-bank', label: 'Cash & Bank', icon: 'wallet' },
    ],
  },
  {
    label: 'Closing & Sharing',
    items: [
      { to: '/daily-closing', label: 'Daily Closing', icon: 'check' },
      { to: '/sharing', label: 'Sharing Fund', icon: 'sharing' },
      { to: '/advances', label: 'Partner Advances', icon: 'advance' },
      { to: '/distributions', label: 'Distributions', icon: 'distribution' },
    ],
  },
  {
    label: 'Insights',
    items: [
      { to: '/reports', label: 'Reports', icon: 'report' },
      { to: '/profit-loss', label: 'Profit & Loss', icon: 'chart' },
    ],
  },
  {
    label: 'Manage',
    items: [
      { to: '/partners', label: 'Partners', icon: 'users' },
      { to: '/ownership', label: 'Ownership', icon: 'share' },
      { to: '/audit', label: 'Audit History', icon: 'history' },
      { to: '/settings', label: 'Settings', icon: 'settings' },
    ],
  },
];

const allNavItems = navGroups.flatMap((group) => group.items);

function navClasses({ isActive }: { isActive: boolean }, collapsed = false): string {
  return `flex items-center rounded-lg py-1.5 text-sm font-medium transition-colors ${collapsed ? 'justify-center px-2' : 'gap-3 px-3'
    } ${isActive ? 'bg-brand-100 text-brand-800 ring-1 ring-brand-400' : 'text-ink-700 hover:bg-slate-100'
    }`;
}

function bottomNavClasses({ isActive }: { isActive: boolean }): string {
  return `flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${isActive ? 'bg-brand-100 text-brand-800' : 'text-ink-500 hover:bg-slate-50'
    }`;
}

function Brand({ compact = false, iconOnly = false }: { compact?: boolean; iconOnly?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img src="/ch-logo.png" alt="Cravings Hour" className="h-9 w-9 rounded-lg object-contain" />
      {!iconOnly && (
        <div className="leading-tight">
          <p className="font-bold text-ink-900">Cravings Hour</p>
          {!compact && <p className="text-xs text-ink-500">Partner finance</p>}
        </div>
      )}
    </div>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden lg:h-auto lg:min-h-screen lg:flex-row lg:overflow-visible">
      <aside
        className={`hidden shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen ${sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
      >
        <div
          className={`flex h-14 shrink-0 items-center border-b border-slate-200 ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-5'
            }`}
        >
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="rounded-lg p-1.5 transition hover:bg-slate-100"
            >
              <img src="/ch-logo.png" alt="Expand sidebar" className="h-9 w-9 rounded-lg object-contain" />
            </button>
          ) : (
            <>
              <Brand />
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="rounded-lg p-1.5 text-ink-500 transition hover:bg-slate-100 hover:text-ink-900"
              >
                <Icon name="panel-close" />
              </button>
            </>
          )}
        </div>
        <div
          className={`no-scrollbar flex-1 overflow-y-auto py-2.5 ${sidebarCollapsed ? 'px-2' : 'px-3'
            }`}
        >
          {navGroups.map((group, groupIndex) => (
            <div
              key={group.label}
              className={
                sidebarCollapsed
                  ? `${groupIndex === 0 ? '' : 'mt-2 border-t border-slate-100 pt-2'}`
                  : 'mb-3 last:mb-0'
              }
            >
              {!sidebarCollapsed && (
                <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                  {group.label}
                </p>
              )}
              <div className="space-y-1">
                {group.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={(props) => navClasses(props, sidebarCollapsed)}
                  >
                    <Icon name={item.icon} />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div
          className={`shrink-0 border-t border-slate-200 py-3 ${sidebarCollapsed ? 'px-2' : 'px-4'
            }`}
        >
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg text-ink-700 transition hover:bg-slate-100 hover:text-ink-900"
            >
              <Icon name="logout" />
            </button>
          ) : (
            <>
              <p className="truncate text-sm font-semibold text-ink-900">{user?.name}</p>
              <p className="truncate text-xs text-ink-500">{user?.email}</p>
              <Button variant="ghost" onClick={handleLogout} className="mt-1.5 w-full justify-start">
                Sign out
              </Button>
            </>
          )}
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
          <div className="lg:hidden">
            <Brand compact />
          </div>
          <div className="hidden lg:block">
            <p className="text-sm text-ink-500">Signed in as Partner</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 sm:inline">
              {user?.name}
            </span>
            <Button variant="secondary" onClick={handleLogout} className="hidden sm:inline-flex">
              Sign out
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 pb-6 pt-6 lg:overflow-visible lg:px-8 lg:pb-10">
          <Outlet />
        </main>
      </div>

      <nav className="z-40 flex shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[
          { to: '/', label: 'Home', icon: 'home' as IconName },
          { to: '/sales', label: 'Sales', icon: 'sales' as IconName },
          { to: '/expenses', label: 'Expenses', icon: 'expense' as IconName },
          { to: '/cash-bank', label: 'Cash & Bank', icon: 'wallet' as IconName },
        ].map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={bottomNavClasses}
          >
            <Icon name={item.icon} />
            {item.label}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen((open) => !open)}
          className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${moreOpen ? 'bg-brand-100 text-brand-800' : 'text-ink-500 hover:bg-slate-50'
            }`}
        >
          <Icon name="settings" />
          More
        </button>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-0 bottom-16 top-0 bg-ink-900/40" />
          <div className="absolute inset-x-3 bottom-16 max-h-[65vh] overflow-y-auto rounded-2xl bg-white p-4 shadow-xl">
            <p className="mb-3 font-semibold text-ink-900">All sections</p>
            <div className="grid grid-cols-2 gap-1">
              {allNavItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMoreOpen(false)}
                  className={navClasses}
                >
                  <Icon name={item.icon} />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              ))}
            </div>
            <Button
              variant="secondary"
              className="mt-3 w-full"
              onClick={() => {
                setMoreOpen(false);
                void handleLogout();
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
