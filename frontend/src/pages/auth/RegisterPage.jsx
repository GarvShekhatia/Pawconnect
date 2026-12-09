import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { extractApiError } from '../../api/client.js';
import { PasswordInput } from '../../components/PasswordInput.jsx';
import { useAuth } from '../../hooks/useAuth.js';

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  city: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(20).optional(),
  role: z.enum(['USER', 'VOLUNTEER', 'ORGANIZATION']),
});

export function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      city: 'Jaipur',
      phone: '',
      role: 'USER',
    },
  });

  async function onSubmit(values) {
    setServerError('');
    try {
      await registerAccount(values);
      navigate('/settings/profile', { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, 'Unable to create account'));
    }
  }

  return (
    <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-bold text-charcoal">Join PawConnect</h1>
      <p className="mt-1 text-sm text-stone-600">
        Help connect stray, rescued, and adoptable animals with caring homes.
      </p>

      {serverError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="reg-name" className="block text-sm font-medium text-charcoal">
            Full name
          </label>
          <input
            id="reg-name"
            type="text"
            {...register('fullName')}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-forest-green focus:outline-none"
            placeholder="Ananya Verma"
          />
          {errors.fullName && (
            <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-sm font-medium text-charcoal">
            Email address
          </label>
          <input
            id="reg-email"
            type="email"
            {...register('email')}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-forest-green focus:outline-none"
            placeholder="ananya@example.com"
          />
          {errors.email && (
            <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-sm font-medium text-charcoal">
            Password
          </label>
          <PasswordInput
            id="reg-password"
            autoComplete="new-password"
            hasError={Boolean(errors.password)}
            {...register('password')}
            placeholder="At least 8 characters"
          />
          {errors.password && (
            <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-city" className="block text-sm font-medium text-charcoal">
              City
            </label>
            <input
              id="reg-city"
              type="text"
              {...register('city')}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-forest-green focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="reg-phone" className="block text-sm font-medium text-charcoal">
              Phone (optional, private)
            </label>
            <input
              id="reg-phone"
              type="tel"
              {...register('phone')}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-forest-green focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-role" className="block text-sm font-medium text-charcoal">
            Account type
          </label>
          <select
            id="reg-role"
            {...register('role')}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm focus:border-forest-green focus:outline-none"
          >
            <option value="USER">Community Member (Adopt, Foster, Report)</option>
            <option value="VOLUNTEER">Volunteer / Rescuer (Pending Verification)</option>
            <option value="ORGANIZATION">NGO / Rescue Organization (Pending Verification)</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-forest-green px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forest-green-dark disabled:opacity-60"
        >
          {isSubmitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-stone-600">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-forest-green hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
