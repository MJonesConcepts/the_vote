'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Lock, User, AtSign, Eye, EyeOff, Camera } from 'lucide-react';
import { Card, Button, Input, Avatar } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { ApiError, users } from '@/lib/api';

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

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [formData, setFormData] = useState({
    email: '',
    username: '',
    displayName: '',
    location: '',
    timeZone: '',
    password: '',
    confirmPassword: '',
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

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
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be smaller than 5MB');
      return;
    }

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file');
      return;
    }

    setAvatarFile(file);
    
    // Create preview
    const reader = new FileReader();
    reader.onloadend = () => {
      setAvatarPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Validation
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    if (formData.username.length < 3) {
      setError('Username must be at least 3 characters');
      return;
    }

    if (!formData.location.trim()) {
      setError('Location is required');
      return;
    }

    if (!formData.timeZone.trim()) {
      setError('Time zone is required');
      return;
    }

    setIsLoading(true);

    try {
      // First, register the user
      await register(
        formData.email,
        formData.username,
        formData.displayName,
        formData.location,
        formData.timeZone,
        formData.password
      );

      // If avatar was selected, upload it
      if (avatarFile) {
    try {
        await users.uploadAvatar(avatarFile);
        await useAuthStore.getState().checkAuth(); // refresh user so avatar is set
      } catch (avatarError) {
        console.error('Avatar upload failed:', avatarError);
      }
    }

router.push('/feed');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('An unexpected error occurred');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-[100dvh] overflow-y-auto px-4 py-6 scrollbar-hide">
        <Card className="p-8 max-w-xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">
              Create your account
            </h2>
            <p className="text-muted-foreground">
              Join The Vote and start making your voice heard
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">
                {error}
              </div>
            )}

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
                  className="absolute bottom-0 right-0 p-2 bg-primary rounded-full text-white hover:bg-primary transition-all cursor-pointer shadow-lg"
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
                <p className="text-xs text-muted-foreground mt-1">
                  Max 5MB • JPG, PNG, GIF
                </p>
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
              required
            />

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Time Zone</label>
              <select
                name="timeZone"
                value={formData.timeZone}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, timeZone: e.target.value }))
                }
                className="w-full rounded-xl border border-border bg-input px-4 py-3 text-foreground"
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
            <Link href="/terms" className="text-muted-foreground hover:text-muted-foreground">Terms of Service</Link>
            {' '}and{' '}
            <Link href="/privacy" className="text-muted-foreground hover:text-muted-foreground">Privacy Policy</Link>.
          </p>
      </Card>
    </div>
  );
}
