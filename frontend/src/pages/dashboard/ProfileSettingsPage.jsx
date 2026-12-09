import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, CheckCircle2, MailWarning, User as UserIcon } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  extractApiError,
  resendVerificationEmail,
  updateMyProfile,
  uploadMyAvatar,
} from '../../api/client.js';
import { useAuth } from '../../hooks/useAuth.js';
import { resolveMediaUrl } from '../../utils/mediaUrl.js';

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  city: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(20).optional(),
});

export function ProfileSettingsPage() {
  const { user, setUser } = useAuth();
  const [feedback, setFeedback] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(profileSchema),
    values: {
      fullName: user?.fullName || '',
      city: user?.city || '',
      phone: user?.phone || '',
    },
  });

  async function onSubmit(values) {
    setFeedback(null);
    try {
      const updated = await updateMyProfile(values);
      setUser(updated);
      setFeedback({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'error', text: extractApiError(err, 'Failed to update profile') });
    }
  }

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadingAvatar(true);
    setFeedback(null);
    try {
      const updated = await uploadMyAvatar(file);
      setUser(updated);
      setFeedback({ type: 'success', text: 'Profile picture updated.' });
    } catch (err) {
      setFeedback({ type: 'error', text: extractApiError(err, 'Failed to upload image') });
    } finally {
      setUploadingAvatar(false);
      event.target.value = '';
    }
  }

  async function handleResendVerification() {
    if (!user?.email) return;
    setResendingEmail(true);
    setFeedback(null);
    try {
      const res = await resendVerificationEmail(user.email);
      setFeedback({ type: 'success', text: res.message });
    } catch (err) {
      setFeedback({ type: 'error', text: extractApiError(err, 'Unable to resend verification email') });
    } finally {
      setResendingEmail(false);
    }
  }

  if (!user) return null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-6">
          <div className="flex items-center gap-4">
            <div className="relative h-20 w-20 overflow-hidden rounded-2xl bg-warm-cream">
              {user.profileImageUrl ? (
                <img
                  src={resolveMediaUrl(user.profileImageUrl)}
                  alt={user.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-forest-green">
                  <UserIcon className="h-9 w-9" />
                </div>
              )}
            </div>
            <div>
              <h1 className="text-xl font-bold text-charcoal">{user.fullName}</h1>
              <p className="text-sm text-stone-600">{user.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full bg-warm-cream px-2.5 py-0.5 text-forest-green">
                  Role: {user.role}
                </span>
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-stone-700">
                  Verification: {user.verificationStatus}
                </span>
              </div>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-off-white px-4 py-2 text-sm font-medium text-charcoal transition hover:bg-warm-cream">
            <Camera className="h-4 w-4 text-forest-green" />
            {uploadingAvatar ? 'Uploading...' : 'Change Photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
              disabled={uploadingAvatar}
              className="hidden"
            />
          </label>
        </div>

        {!user.isEmailVerified ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div className="flex items-center gap-2">
              <MailWarning className="h-5 w-5 text-soft-orange" />
              <span>Please verify your email address (check Mailpit in dev at localhost:8025).</span>
            </div>
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={resendingEmail}
              className="rounded-lg bg-soft-orange px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {resendingEmail ? 'Sending...' : 'Resend Email'}
            </button>
          </div>
        ) : (
          <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="h-5 w-5 text-forest-green" />
            <span>Email address verified.</span>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`mt-4 rounded-xl px-4 py-3 text-sm ${
              feedback.type === 'success'
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="prof-name" className="block text-sm font-medium text-charcoal">
              Full name
            </label>
            <input
              id="prof-name"
              type="text"
              {...register('fullName')}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-forest-green focus:outline-none"
            />
            {errors.fullName && (
              <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-city" className="block text-sm font-medium text-charcoal">
                City
              </label>
              <input
                id="prof-city"
                type="text"
                {...register('city')}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-forest-green focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prof-phone" className="block text-sm font-medium text-charcoal">
                Phone number (kept private)
              </label>
              <input
                id="prof-phone"
                type="tel"
                {...register('phone')}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-forest-green focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-forest-green px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-forest-green-dark disabled:opacity-60"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
