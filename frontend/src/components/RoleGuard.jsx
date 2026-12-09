import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

export function RoleGuard({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-stone-600">
        Checking permissions...
      </div>
    );
  }

  if (!user || !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-amber-900">
        <ShieldAlert className="mx-auto h-10 w-10 text-soft-orange" />
        <h2 className="mt-3 text-lg font-semibold">Access Restricted</h2>
        <p className="mt-1 text-sm text-amber-800">
          Your account role does not have permission to view this page.
        </p>
        <Link
          to="/"
          className="mt-4 inline-block rounded-xl bg-forest-green px-4 py-2 text-sm font-medium text-white hover:bg-forest-green-dark"
        >
          Return Home
        </Link>
      </div>
    );
  }

  return children;
}
