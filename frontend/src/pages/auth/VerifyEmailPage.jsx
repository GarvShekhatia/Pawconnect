import { CheckCircle2, MailWarning } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { extractApiError, verifyEmailToken } from '../../api/client.js';
import { useAuth } from '../../hooks/useAuth.js';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const { isAuthenticated, refreshUser } = useAuth();
  const [status, setStatus] = useState(token ? 'verifying' : 'missing');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    async function verify() {
      try {
        const res = await verifyEmailToken(token);
        if (!cancelled) {
          setStatus('success');
          setMessage(res.message || 'Email verified successfully.');
          if (isAuthenticated) {
            await refreshUser();
          }
        }
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setMessage(extractApiError(err, 'Verification link is invalid or expired.'));
        }
      }
    }

    void verify();
    return () => {
      cancelled = true;
    };
  }, [token, isAuthenticated, refreshUser]);

  return (
    <div className="mx-auto mt-12 max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
      {status === 'verifying' && (
        <p className="text-sm text-stone-600">Verifying your email address...</p>
      )}

      {status === 'success' && (
        <>
          <CheckCircle2 className="mx-auto h-12 w-12 text-forest-green" />
          <h1 className="mt-3 text-xl font-bold text-charcoal">Email Verified</h1>
          <p className="mt-2 text-sm text-stone-600">{message}</p>
          <Link
            to="/settings/profile"
            className="mt-5 inline-block rounded-xl bg-forest-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-green-dark"
          >
            Go to Profile
          </Link>
        </>
      )}

      {(status === 'error' || status === 'missing') && (
        <>
          <MailWarning className="mx-auto h-12 w-12 text-soft-orange" />
          <h1 className="mt-3 text-xl font-bold text-charcoal">Verification Failed</h1>
          <p className="mt-2 text-sm text-stone-600">
            {message || 'No verification token was provided in the link.'}
          </p>
          <Link
            to="/login"
            className="mt-5 inline-block rounded-xl bg-forest-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-green-dark"
          >
            Back to Login
          </Link>
        </>
      )}
    </div>
  );
}
