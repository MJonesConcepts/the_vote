'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import { Mail, Lock, User, AtSign, Eye, EyeOff, Camera } from 'lucide-react';
import { Card, Button, Input, Avatar } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { ApiError } from '@/lib/api';
import { ENABLE_ZKID } from '@/lib/flags';
import { TermsModal } from '@/components/auth/TermsModal';
import ZkidEnrollmentGate from '@/components/auth/ZkidEnrollmentGate';

const PENDING_AVATAR_KEY = 'iswi_pending_avatar';
const PENDING_AVATAR_TYPE_KEY = 'iswi_pending_avatar_type';

const TIME_ZONES = [
  { value: 'America/Los_Angeles', label: 'Pacific Time (US & Canada)' },
  { value: 'America/Denver', label: 'Mountain Time (US & Canada)' },
  { value: 'America/Chicago', label: 'Central Time (US & Canada)' },
  { value: 'America/New_York', label: 'Eastern Time (US & Canada)' },
  { value: 'America/Anchorage', label: 'Alaska' },
  { value: 'Pacific/Honolulu', label: 'Hawaii' },
  { value: 'America/Phoenix', label: 'Arizona' },
  { value: 'America/Mexico_City', label: 'Mexico City' },
  { value: 'America/Sao_Paulo', label: 'Sao Paulo' },
  { value: 'Europe/London', label: 'London (GMT)' },
  { value: 'Europe/Paris', label: 'Paris' },
  { value: 'Europe/Berlin', label: 'Berlin' },
  { value: 'Europe/Madrid', label: 'Madrid' },
  { value: 'Europe/Rome', label: 'Rome' },
  { value: 'Africa/Johannesburg', label: 'Johannesburg' },
  { value: 'Asia/Dubai', label: 'Dubai' },
  { value: 'Asia/Kolkata', label: 'India Standard Time' },
  { value: 'Asia/Bangkok', label: 'Bangkok' },
  { value: 'Asia/Shanghai', label: 'China Standard Time' },
  { value: 'Asia/Tokyo', label: 'Tokyo' },
  { value: 'Asia/Seoul', label: 'Seoul' },
  { value: 'Australia/Sydney', label: 'Sydney' },
  { value: 'Australia/Perth', label: 'Perth' },
  { value: 'Pacific/Auckland', label: 'Auckland' },
];

type RegisterField =
  | 'avatar'
  | 'email'
  | 'username'
  | 'displayName'
  | 'location'
  | 'timeZone'
  | 'password'
  | 'confirmPassword';

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>('');
  const [formData, setFormData] = useState({
    email: '',
    username: '',
    displayName: '',
    location: '',
    timeZone: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<RegisterField, string>>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [zkidReady, setZkidReady] = useState(!ENABLE_ZKID);
  const [zkidBlocksSignup, setZkidBlocksSignup] = useState(false);

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      setFormData((prev) => ({ ...prev, timeZone: prev.timeZone || tz }));
    } catch {
      // ignore
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
    const field = e.target.name as RegisterField;
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors((prev) => ({ ...prev, avatar: 'Image must be smaller than 5MB.' }));
      return;
    }
    if (!file.type.startsWith('image/')) {
      setFieldErrors((prev) => ({ ...prev, avatar: 'Please upload an image file.' }));
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setFieldErrors((prev) => ({ ...prev, avatar: undefined }));
  };

  const validateFields = (): boolean => {
    setError('');
    setFieldErrors({});

    if (formData.password !== formData.confirmPassword) {
      setFieldErrors({ confirmPassword: 'Passwords do not match.' });
      setError('Please fix the highlighted field.');
      return false;
    }
    if (formData.password.length < 8) {
      setFieldErrors({ password: 'Password must be at least 8 characters.' });
      setError('Please fix the highlighted field.');
      return false;
    }
    if (formData.username.length < 3) {
      setFieldErrors({ username: 'Username must be at least 3 characters.' });
      setError('Please fix the highlighted field.');
      return false;
    }
    if (!formData.location.trim()) {
      setFieldErrors({ location: 'Location is required.' });
      setError('Please fix the highlighted field.');
      return false;
    }
    if (!formData.timeZone.trim()) {
      setFieldErrors({ timeZone: 'Time zone is required.' });
      setError('Please fix the highlighted field.');
      return false;
    }
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (ENABLE_ZKID && zkidBlocksSignup && !zkidReady) {
      setError('ZKID enrollment requires a ready physical mobile device.');
      return;
    }
    if (validateFields()) setShowTerms(true);
  };

  const handleAgree = async () => {
    setIsLoading(true);
    try {
      const result = await register(
        formData.email,
        formData.username,
        formData.displayName,
        formData.location,
        formData.timeZone,
        formData.password
      );

      if (avatarFile) {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            localStorage.setItem(PENDING_AVATAR_KEY, reader.result as string);
            localStorage.setItem(PENDING_AVATAR_TYPE_KEY, avatarFile.type);
          } catch {
            // localStorage full — avatar will need to be set from settings
          }
        };
        reader.readAsDataURL(avatarFile);
      }

      setShowTerms(false);
      const verifyParams = new URLSearchParams({
        sent: '1',
        email: formData.email,
      });
      if (result?.verificationUrl) {
        verifyParams.set('debugVerificationUrl', result.verificationUrl);
      }
      router.push(`/auth/verify?${verifyParams.toString()}`);
    } catch (err) {
      setShowTerms(false);
      if (err instanceof ApiError) {
        if (Array.isArray(err.body?.errors) && err.body.errors.length > 0) {
          const nextErrors: Partial<Record<RegisterField, string>> = {};
          for (const issue of err.body.errors) {
            const rawField = String(issue?.field || '').replace(/^body\./, '');
            const message = String(issue?.message || 'Invalid value');
            if (rawField === 'email') nextErrors.email = message;
            else if (rawField === 'username') nextErrors.username = message;
            else if (rawField === 'displayName') nextErrors.displayName = message;
            else if (rawField === 'location') nextErrors.location = message;
            else if (rawField === 'timeZone') nextErrors.timeZone = message;
            else if (rawField === 'password') nextErrors.password = message;
          }
          setFieldErrors(nextErrors);
          setError('Please review the highlighted fields.');
        } else {
          setError(err.message);
        }
      } else {
        setError('An unexpected error occurred');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-[100dvh] overflow-y-auto px-0 py-4 sm:px-4 sm:py-6 scrollbar-hide">
        <Card className="w-screen max-w-none rounded-none border-x-0 p-5 sm:w-full sm:max-w-xl sm:rounded-xl sm:border sm:p-8 sm:mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">
              Create your account
            </h2>
            <p className="text-muted-foreground">
              Join Iswi-Linc and start making your voice heard
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">
                <p>{error}</p>
                {Object.entries(fieldErrors).filter(([, msg]) => Boolean(msg)).length > 0 && (
                  <ul className="mt-2 list-disc pl-5 space-y-1">
                    {Object.entries(fieldErrors)
                      .filter(([, msg]) => Boolean(msg))
                      .map(([field, msg]) => (
                        <li key={field}>
                          <strong>{field}:</strong> {msg}
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            )}

            <ZkidEnrollmentGate
              onReadyChange={setZkidReady}
              onBlockingChange={setZkidBlocksSignup}
            />

            {/* Avatar Upload */}
            <div className="flex flex-col items-center gap-3 py-4">
              <div className="relative">
                <Avatar
                  src={avatarPreview}
                  name={formData.displayName || 'User'}
                  size="xl"
                  className="w-24 h-24"
                />
                <label
                  htmlFor="avatar-input"
                  className="absolute bottom-0 right-0 p-2 bg-primary rounded-full text-white hover:bg-primary/90 transition-all cursor-pointer shadow-lg"
                >
                  <Camera className="w-4 h-4" />
                </label>
                <input
                  ref={fileInputRef}
                  id="avatar-input"
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </div>
              <div className="text-center">
                <p className="text-sm text-muted-foreground">
                  {avatarFile ? avatarFile.name : 'Add profile picture (optional)'}
                </p>
                <p className="text-xs text-muted-foreground mt-1">Max 5MB · JPG, PNG, GIF</p>
                {fieldErrors.avatar && <p className="mt-2 text-sm text-destructive">{fieldErrors.avatar}</p>}
              </div>
            </div>

            <Input
              label="Email"
              type="email"
              name="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={handleChange}
              icon={<Mail className="w-5 h-5" />}
              error={fieldErrors.email}
              required
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Username"
                type="text"
                name="username"
                placeholder="johndoe"
                value={formData.username}
                onChange={handleChange}
                icon={<AtSign className="w-5 h-5" />}
                error={fieldErrors.username}
                required
              />

              <Input
                label="Display Name"
                type="text"
                name="displayName"
                placeholder="John Doe"
                value={formData.displayName}
                onChange={handleChange}
                icon={<User className="w-5 h-5" />}
                error={fieldErrors.displayName}
                required
              />
            </div>

            <Input
              label="Location"
              type="text"
              name="location"
              placeholder="City, State/Province, Country"
              value={formData.location}
              onChange={handleChange}
              icon={<User className="w-5 h-5" />}
              error={fieldErrors.location}
              required
            />

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Time Zone</label>
              <select
                name="timeZone"
                value={formData.timeZone}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, timeZone: e.target.value }));
                  setFieldErrors((prev) => ({ ...prev, timeZone: undefined }));
                }}
                className={clsx(
                  'w-full rounded-xl border bg-input px-4 py-3 text-foreground',
                  fieldErrors.timeZone
                    ? 'border-destructive focus:border-destructive focus:ring-destructive/50'
                    : 'border-border'
                )}
                required
              >
                <option value="" disabled>
                  Select time zone
                </option>
                {TIME_ZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
              {fieldErrors.timeZone && <p className="mt-2 text-sm text-destructive">{fieldErrors.timeZone}</p>}
            </div>

            <div className="relative">
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                name="password"
                placeholder="••••••••"
                value={formData.password}
                onChange={handleChange}
                icon={<Lock className="w-5 h-5" />}
                error={fieldErrors.password}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-[38px] text-muted-foreground hover:text-muted-foreground"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            <Input
              label="Confirm Password"
              type={showPassword ? 'text' : 'password'}
              name="confirmPassword"
              placeholder="••••••••"
              value={formData.confirmPassword}
              onChange={handleChange}
              icon={<Lock className="w-5 h-5" />}
              error={fieldErrors.confirmPassword}
              required
            />

            <div className="text-xs text-muted-foreground">
              Password must contain at least 8 characters, including uppercase, lowercase, and a number.
            </div>

            <Button
              type="submit"
              className="w-full"
              size="lg"
              isLoading={isLoading}
            >
              Create account
            </Button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-muted-foreground">
              Already have an account?{' '}
              <Link href="/auth/login" className="text-primary hover:text-primary font-medium">
                Sign in
              </Link>
            </p>
          </div>

          <p className="mt-6 text-xs text-muted-foreground text-center">
            By creating an account, you agree to our{' '}
            <Link href="/transparency" className="text-muted-foreground hover:text-muted-foreground">Terms of Service</Link>
            {' '}and{' '}
            <Link href="/transparency" className="text-muted-foreground hover:text-muted-foreground">Privacy Policy</Link>.
          </p>
        </Card>

      <TermsModal
        open={showTerms}
        onAgree={handleAgree}
        onDecline={() => setShowTerms(false)}
        isLoading={isLoading}
      />
    </div>
  );
}
