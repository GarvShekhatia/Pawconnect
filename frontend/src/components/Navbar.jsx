import { Heart, LayoutDashboard, LogOut, PawPrint, PlusCircle, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { NotificationBell } from './NotificationBell.jsx';

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-green text-white">
            <PawPrint className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-lg font-bold tracking-tight text-charcoal">
              PawConnect
            </span>
            <span className="block text-xs text-stone-500">
              Adoption &amp; Rescue Community
            </span>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-2 text-sm font-medium sm:gap-3">
          <Link
            to="/discover"
            className="rounded-lg px-2.5 py-1.5 text-stone-700 transition hover:bg-warm-cream hover:text-charcoal"
          >
            Discover
          </Link>
          <Link
            to="/rescue"
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-soft-orange transition hover:bg-amber-50"
          >
            <ShieldAlert className="h-4 w-4" />
            Rescues
          </Link>
          <Link
            to="/lost-found"
            className="rounded-lg px-2.5 py-1.5 text-stone-700 transition hover:bg-warm-cream hover:text-charcoal"
          >
            Lost &amp; Found
          </Link>
          <Link
            to="/organizations"
            className="rounded-lg px-2.5 py-1.5 text-stone-700 transition hover:bg-warm-cream hover:text-charcoal"
          >
            Shelters
          </Link>

          {isAuthenticated ? (
            <>
              <Link
                to="/animals/new"
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest-green px-3 py-1.5 text-white transition hover:bg-forest-green-dark"
              >
                <PlusCircle className="h-4 w-4" />
                Post
              </Link>
              <Link
                to="/volunteer"
                className="rounded-lg px-2.5 py-1.5 text-forest-green transition hover:bg-warm-cream"
              >
                Volunteer
              </Link>
              <Link
                to="/foster"
                className="rounded-lg px-2.5 py-1.5 text-forest-green transition hover:bg-warm-cream"
              >
                Foster
              </Link>
              <Link
                to="/messages"
                className="rounded-lg px-2.5 py-1.5 text-stone-700 transition hover:bg-warm-cream"
              >
                Messages
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1 rounded-lg bg-warm-cream px-2.5 py-1.5 text-charcoal hover:bg-stone-200"
              >
                <LayoutDashboard className="h-4 w-4 text-forest-green" />
                <span className="max-w-24 truncate">{user?.fullName || 'Dashboard'}</span>
              </Link>
              <Link
                to="/saved"
                aria-label="Saved animals"
                className="inline-flex items-center rounded-lg p-1.5 text-soft-orange hover:bg-warm-cream"
              >
                <Heart className="h-4 w-4" />
              </Link>
              <Link
                to="/preferences"
                className="rounded-lg px-2.5 py-1.5 text-forest-green transition hover:bg-warm-cream"
              >
                Matches
              </Link>
              <NotificationBell />
              {user?.role === 'ADMIN' && (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1 rounded-lg bg-forest-green/10 px-2.5 py-1.5 text-forest-green hover:bg-forest-green/20"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Admin
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-2.5 py-1.5 text-stone-700 transition hover:bg-stone-100"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/status"
                className="rounded-lg px-2.5 py-1.5 text-stone-700 transition hover:bg-warm-cream"
              >
                Status
              </Link>
              <Link
                to="/login"
                className="rounded-lg px-3 py-1.5 text-stone-700 transition hover:bg-warm-cream"
              >
                Log in
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-forest-green px-4 py-2 text-white transition hover:bg-forest-green-dark"
              >
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
