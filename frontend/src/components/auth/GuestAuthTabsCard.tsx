'use client';

import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { useRouter } from 'next/navigation';
import { Card, Button, Input } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { ENABLE_ZKID } from '@/lib/flags';
import { useAuthStore } from '@/store/auth';
import ZkidEnrollmentGate from '@/components/auth/ZkidEnrollmentGate';

type GuestTab = 'login' | 'signup';
type LoginField = 'emailOrUsername' | 'password';
type SignupField =
  | 'email'
  | 'username'
  | 'displayName'
  | 'location'
  | 'timeZone'
  | 'password'
  | 'confirmPassword';

const TIME_ZONES = [
  { value: 'America/Los_Angeles', label: 'Pacific Time (US & Canada)' },
  { value: 'America/Denver', label: 'Mountain Time (US & Canada)' },
  { value: 'America/Chicago', label: 'Central Time (US & Canada)' },
  { value: 'America/New_York', label: 'Eastern Time (US & Canada)' },
  { value: 'Europe/London', label: 'London (GMT)' },
  { value: 'Europe/Paris', label: 'Paris' },
  { value: 'Asia/Kolkata', label: 'India Standard Time' },
  { value: 'Asia/Tokyo', label: 'Tokyo' },
  { value: 'Australia/Sydney', label: 'Sydney' },
];

export default function GuestAuthTabsCard() {
  const router = useRouter();
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const [tab, setTab] = useState<GuestTab>('login');
  const [globalError, setGlobalError] = useState('');

  const [loginData, setLoginData] = useState({ emailOrUsername: '', password: '' });
  const [loginErrors, setLoginErrors] = useState<Partial<Record<LoginField, string>>>({});
  const [isLoginLoading, setIsLoginLoading] = useState(false);

  const [signupData, setSignupData] = useState({
    email: '',
    username: '',
    displayName: '',
    location: '',
    timeZone: '',
    password: '',
    confirmPassword: '',
  });
  const [signupErrors, setSignupErrors] = useState<Partial<Record<SignupField, string>>>({});
  const [isSignupLoading, setIsSignupLoading] = useState(false);
  const [zkidReady, setZkidReady] = useState(!ENABLE_ZKID);
  const [zkidBlocksSignup, setZkidBlocksSignup] = useState(false);

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      setSignupData((prev) => ({ ...prev, timeZone: prev.timeZone || tz }));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) router.push('/feed');
  }, [isAuthenticated, router]);

  const clearGlobal = () => setGlobalError('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearGlobal();
    setLoginErrors({});

    if (!loginData.emailOrUsername.trim()) {
      setLoginErrors({ emailOrUsername: 'Email or username is required.' });
      setGlobalError('Please fix the highlighted field.');
      return;
    }
    if (!loginData.password) {
      setLoginErrors({ password: 'Password is required.' });
      setGlobalError('Please fix the highlighted field.');
      return;
    }

    setIsLoginLoading(true);
    try {
      await login(loginData.emailOrUsername, loginData.password);
      router.push('/feed');
    } catch (err) {
      if (err instanceof ApiError) {
        if (Array.isArray(err.body?.errors) && err.body.errors.length > 0) {
          const next: Partial<Record<LoginField, string>> = {};
          for (const issue of err.body.errors) {
            const rawField = String(issue?.field || '').replace(/^body\./, '');
            const message = String(issue?.message || 'Invalid value');
            if (rawField === 'emailOrUsername' || rawField === 'email' || rawField === 'username') next.emailOrUsername = message;
            if (rawField === 'password') next.password = message;
          }
          setLoginErrors(next);
          setGlobalError('Please review the highlighted fields.');
        } else {
          setGlobalError(err.message || 'Failed to sign in.');
        }
      } else {
        setGlobalError(err instanceof Error ? err.message : 'An unexpected error occurred.');
      }
    } finally {
      setIsLoginLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    clearGlobal();
    setSignupErrors({});

    if (ENABLE_ZKID && zkidBlocksSignup && !zkidReady) {
      setGlobalError('ZKID enrollment requires a ready physical mobile device.');
      return;
    }
    if (signupData.password !== signupData.confirmPassword) {
      setSignupErrors({ confirmPassword: 'Passwords do not match.' });
      setGlobalError('Please fix the highlighted field.');
      return;
    }
    if (signupData.password.length < 8) {
      setSignupErrors({ password: 'Password must be at least 8 characters.' });
      setGlobalError('Please fix the highlighted field.');
      return;
    }
    if (signupData.username.length < 3) {
      setSignupErrors({ username: 'Username must be at least 3 characters.' });
      setGlobalError('Please fix the highlighted field.');
      return;
    }
    if (!signupData.location.trim()) {
      setSignupErrors({ location: 'Location is required.' });
      setGlobalError('Please fix the highlighted field.');
      return;
    }
    if (!signupData.timeZone.trim()) {
      setSignupErrors({ timeZone: 'Time zone is required.' });
      setGlobalError('Please fix the highlighted field.');
      return;
    }

    setIsSignupLoading(true);
    try {
      await register(
        signupData.email,
        signupData.username,
        signupData.displayName,
        signupData.location,
        signupData.timeZone,
        signupData.password
      );
      router.push(`/auth/verify?sent=1&email=${encodeURIComponent(signupData.email)}`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (Array.isArray(err.body?.errors) && err.body.errors.length > 0) {
          const next: Partial<Record<SignupField, string>> = {};
          for (const issue of err.body.errors) {
            const rawField = String(issue?.field || '').replace(/^body\./, '');
            const message = String(issue?.message || 'Invalid value');
            if (rawField === 'email') next.email = message;
            else if (rawField === 'username') next.username = message;
            else if (rawField === 'displayName') next.displayName = message;
            else if (rawField === 'location') next.location = message;
            else if (rawField === 'timeZone') next.timeZone = message;
            else if (rawField === 'password') next.password = message;
          }
          setSignupErrors(next);
          setGlobalError('Please review the highlighted fields.');
        } else {
          setGlobalError(err.message || 'Failed to sign up.');
        }
      } else {
        setGlobalError('An unexpected error occurred.');
      }
    } finally {
      setIsSignupLoading(false);
    }
  };

  return (
    <Card className="w-screen max-w-none rounded-none border-x-0 p-5 sm:w-full sm:rounded-xl sm:border sm:p-6 md:p-8">
      <div className="text-center mb-6">
        <h2 className="text-2xl font-bold text-foreground">Welcome to Iswi-Linc</h2>
        <p className="text-muted-foreground text-sm mt-1">
          Sign in or create an account to access your home feed.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 p-1 bg-muted/50 rounded-xl mb-6">
        <button
          type="button"
          onClick={() => {
            setTab('login');
            clearGlobal();
          }}
          className={clsx(
            'px-4 py-2 rounded-lg text-sm font-medium transition-all',
            tab === 'login' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          Login
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('signup');
            clearGlobal();
          }}
          className={clsx(
            'px-4 py-2 rounded-lg text-sm font-medium transition-all',
            tab === 'signup' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          Sign up
        </button>
      </div>

      {globalError && (
        <div className="p-3 mb-4 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-sm">
          {globalError}
        </div>
      )}

      {tab === 'login' ? (
        <form onSubmit={handleLogin} className="space-y-4">
          <Input
            label="Email or Username"
            type="text"
            value={loginData.emailOrUsername}
            onChange={(e) => {
              setLoginData((prev) => ({ ...prev, emailOrUsername: e.target.value }));
              setLoginErrors((prev) => ({ ...prev, emailOrUsername: undefined }));
            }}
            error={loginErrors.emailOrUsername}
            required
          />
          <Input
            label="Password"
            type="password"
            value={loginData.password}
            onChange={(e) => {
              setLoginData((prev) => ({ ...prev, password: e.target.value }));
              setLoginErrors((prev) => ({ ...prev, password: undefined }));
            }}
            error={loginErrors.password}
            required
          />
          <Button type="submit" className="w-full" isLoading={isLoginLoading}>
            Login
          </Button>
        </form>
      ) : (
        <form onSubmit={handleSignup} className="space-y-4">
          <ZkidEnrollmentGate
            onReadyChange={setZkidReady}
            onBlockingChange={setZkidBlocksSignup}
          />
          <Input
            label="Email"
            type="email"
            value={signupData.email}
            onChange={(e) => {
              setSignupData((prev) => ({ ...prev, email: e.target.value }));
              setSignupErrors((prev) => ({ ...prev, email: undefined }));
            }}
            error={signupErrors.email}
            required
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Username"
              type="text"
              value={signupData.username}
              onChange={(e) => {
                setSignupData((prev) => ({ ...prev, username: e.target.value }));
                setSignupErrors((prev) => ({ ...prev, username: undefined }));
              }}
              error={signupErrors.username}
              required
            />
            <Input
              label="Display Name"
              type="text"
              value={signupData.displayName}
              onChange={(e) => {
                setSignupData((prev) => ({ ...prev, displayName: e.target.value }));
                setSignupErrors((prev) => ({ ...prev, displayName: undefined }));
              }}
              error={signupErrors.displayName}
              required
            />
          </div>
          <Input
            label="Location"
            type="text"
            value={signupData.location}
            onChange={(e) => {
              setSignupData((prev) => ({ ...prev, location: e.target.value }));
              setSignupErrors((prev) => ({ ...prev, location: undefined }));
            }}
            error={signupErrors.location}
            required
          />
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">Time Zone</label>
            <select
              value={signupData.timeZone}
              onChange={(e) => {
                setSignupData((prev) => ({ ...prev, timeZone: e.target.value }));
                setSignupErrors((prev) => ({ ...prev, timeZone: undefined }));
              }}
              className={clsx(
                'w-full rounded-xl border bg-input px-4 py-3 text-foreground',
                signupErrors.timeZone ? 'border-destructive' : 'border-border'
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
            {signupErrors.timeZone && <p className="mt-2 text-sm text-destructive">{signupErrors.timeZone}</p>}
          </div>
          <Input
            label="Password"
            type="password"
            value={signupData.password}
            onChange={(e) => {
              setSignupData((prev) => ({ ...prev, password: e.target.value }));
              setSignupErrors((prev) => ({ ...prev, password: undefined }));
            }}
            error={signupErrors.password}
            required
          />
          <Input
            label="Confirm Password"
            type="password"
            value={signupData.confirmPassword}
            onChange={(e) => {
              setSignupData((prev) => ({ ...prev, confirmPassword: e.target.value }));
              setSignupErrors((prev) => ({ ...prev, confirmPassword: undefined }));
            }}
            error={signupErrors.confirmPassword}
            required
          />
          <Button type="submit" className="w-full" isLoading={isSignupLoading}>
            Sign up
          </Button>
        </form>
      )}
    </Card>
  );
}
