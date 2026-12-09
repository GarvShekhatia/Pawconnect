import { BarChart3, Building2, ClipboardList, Flag, LayoutDashboard, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { ProtectedRoute } from '../components/ProtectedRoute.jsx';
import { RoleGuard } from '../components/RoleGuard.jsx';

const LINKS = [
  { to: '/admin', end: true, label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/volunteers', label: 'Volunteers', icon: UserCheck },
  { to: '/admin/organizations', label: 'Organizations', icon: Building2 },
  { to: '/admin/reports', label: 'Reports', icon: Flag },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ClipboardList },
];

export function AdminLayout() {
  return (
    <ProtectedRoute>
      <RoleGuard allowedRoles={['ADMIN']}>
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-green text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-charcoal">Admin Moderation</h1>
                <p className="text-xs text-stone-500">All actions are recorded in audit logs</p>
              </div>
            </div>

            <nav className="flex flex-wrap gap-2">
              {LINKS.map(({ to, end, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                      isActive
                        ? 'bg-forest-green text-white'
                        : 'border border-stone-200 bg-white text-stone-700 hover:bg-warm-cream'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>

          <Outlet />
        </div>
      </RoleGuard>
    </ProtectedRoute>
  );
}
