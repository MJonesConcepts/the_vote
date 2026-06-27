'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import {
  Settings,
  User,
  Bell,
  ClipboardCheck,
  Fingerprint,
  IdCard,
  Shield,
  Palette,
  Camera,
  ChevronDown,
  Save,
  Eye,
  EyeOff,
  BarChart2,
  Server,
  Trash2,
  UserPlus,
  Copy,
} from 'lucide-react';

import { Card, Button, Input, Avatar } from '@/components/ui';
import { IdentityVerificationSettings } from '@/components/settings/IdentityVerificationSettings';
import { AdminIdentityReviewSettings } from '@/components/settings/AdminIdentityReviewSettings';
import { users, auth, adposts, adminUsers, identityVerification, type AdPost, type AdminUserDeleteReadiness, type IdentityVouchToken } from '@/lib/api';
import { useAppTheme } from '@/lib/appTheme';
import { useAuthStore } from '@/store/auth';
import {
  fetchZkidStatus,
  getZkidCapabilityStatus,
  isNativeZkidApp,
  reportZkidDeviceCheck,
  completeZkidEnrollment,
  type ZkidBackendStatus,
  type ZkidCapabilityStatus,
} from '@/lib/zkid';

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

type SettingsTab = 'profile' | 'account' | 'notifications' | 'identity' | 'vouch' | 'zkid' | 'call-readiness' | 'node' | 'privacy' | 'ads' | 'identity-review' | 'user-reset';

type AndroidCallReadiness = {
  notificationsEnabled?: boolean;
  notificationPermissionGranted?: boolean;
  manageOwnCallsGranted?: boolean;
  batteryOptimizationsIgnored?: boolean;
  canUseFullScreenIntent?: boolean;
  callChannelId?: string;
  callChannelImportance?: number;
  sdk?: number;
};

type AndroidNodeStatus = {
  available?: boolean;
  platform?: string;
  enabled?: boolean;
  syncing?: boolean;
  nodeId?: string;
  apiUrl?: string;
  chainUrl?: string;
  lastSyncAt?: number;
  lastError?: string;
  valid?: boolean;
  headerCount?: number;
  tipIndex?: number;
  tampered?: number | null;
  intervalMs?: number;
  storeHash?: string;
  sdk?: number;
};

type ZkidSetupState = {
  backend: ZkidBackendStatus | null;
  device: ZkidCapabilityStatus | null;
  localEnrolledAt: string;
};

const ZKID_LOCAL_ENROLLED_AT_KEY = 'iswi_zkid_local_enrolled_at_v1';

export default function SettingsPage() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const { user, updateUser, logout, deleteAccount, checkAuth, isAuthenticated, isLoading: authLoading } = useAuthStore();
  const isDark = theme === 'dark';

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const [adsLoading, setAdsLoading] = useState(false);
  const [adsData, setAdsData] = useState<{
    totals: { views: number; clicks: number };
    ads: AdPost[];
    daily: { date: string; views: number; clicks: number }[];
  } | null>(null);
  const [adminAds, setAdminAds] = useState<AdPost[]>([]);
  const [callReadiness, setCallReadiness] = useState<AndroidCallReadiness | null>(null);
  const [callReadinessError, setCallReadinessError] = useState('');
  const [nodeStatus, setNodeStatus] = useState<AndroidNodeStatus | null>(null);
  const [nodeStatusError, setNodeStatusError] = useState('');
  const nodeDeviceLabel = nodeStatus?.platform === 'desktop' ? 'desktop app' : nodeStatus?.sdk ? 'Android app' : 'app';
  const [zkidSetup, setZkidSetup] = useState<ZkidSetupState>({
    backend: null,
    device: null,
    localEnrolledAt: '',
  });
  const [zkidLoading, setZkidLoading] = useState(false);
  const [zkidError, setZkidError] = useState('');
  const [adminUserIdentifier, setAdminUserIdentifier] = useState('');
  const [adminUserReadiness, setAdminUserReadiness] = useState<AdminUserDeleteReadiness | null>(null);
  const [adminUserLoading, setAdminUserLoading] = useState(false);
  const [adminUserMessage, setAdminUserMessage] = useState('');
  const [adminUserError, setAdminUserError] = useState('');
  const [vouchEmail, setVouchEmail] = useState('');
  const [vouchTokens, setVouchTokens] = useState<IdentityVouchToken[]>([]);
  const [createdVouchToken, setCreatedVouchToken] = useState<IdentityVouchToken | null>(null);
  const [vouchLoading, setVouchLoading] = useState(false);
  const [vouchError, setVouchError] = useState('');


  // Profile form
  const [profileForm, setProfileForm] = useState({
    displayName: '',
    bio: '',
    location: '',
    timeZone: '',
    website: '',
  });

  // Password form
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPasswords, setShowPasswords] = useState(false);

  // Initialize form with user data
  useEffect(() => {
    if (user) {
      setProfileForm({
        displayName: user.displayName || '',
        bio: user.bio || '',
        location: user.location || '',
        timeZone: user.timeZone || '',
        website: user.website || '',
      });
    }
  }, [user]);

  // Redirect if not authenticated - wait for auth check to finish first
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/auth/login');
    }
  }, [authLoading, isAuthenticated, router]);

  // Read initial tab from URL on the client to avoid static export failures.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab && ['profile', 'account', 'notifications', 'identity', 'vouch', 'zkid', 'call-readiness', 'node', 'privacy', 'ads', 'identity-review', 'user-reset'].includes(tab)) {
      setActiveTab(tab as SettingsTab);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'ads') return;
    setAdsLoading(true);
    if (user?.role === 'SUPERUSER') {
      adposts
        .adminList()
        .then((res) => {
          setAdminAds(res.data || []);
        })
        .catch((err: any) => {
          setError(err?.message || 'Failed to load ads');
        })
        .finally(() => setAdsLoading(false));
      return;
    }

    adposts
      .analytics(30)
      .then((res) => {
        setAdsData(res.data);
      })
      .catch((err: any) => {
        setError(err?.message || 'Failed to load ad analytics');
      })
      .finally(() => setAdsLoading(false));
  }, [activeTab]);

  const loadCallReadiness = () => {
    setCallReadinessError('');
    if (typeof window === 'undefined') return;
    const native = (window as any).__iswiNative;
    if (!native?.getCallReadiness) {
      setCallReadiness(null);
      setCallReadinessError('Android call readiness is only available inside the Iswi-Linc Android app.');
      return;
    }
    try {
      const raw = native.getCallReadiness();
      const parsed = JSON.parse(raw || '{}');
      setCallReadiness(parsed);
      if (parsed?.canUseFullScreenIntent && parsed?.batteryOptimizationsIgnored) {
        window.localStorage.setItem('iswi_android_call_readiness_complete_v1', 'true');
      }
    } catch {
      setCallReadiness(null);
      setCallReadinessError('Unable to read Android call readiness.');
    }
  };

  useEffect(() => {
    if (activeTab === 'zkid') loadZkidSetupStatus();
    if (activeTab === 'vouch') loadVouchTokens();
    if (activeTab === 'call-readiness') loadCallReadiness();
    if (activeTab === 'node') loadNodeStatus();
  }, [activeTab]);

  const callNativeSetting = (
    method: 'openFullScreenIntentSettings' | 'openAppNotificationSettings' | 'openBatterySettings'
  ) => {
    if (typeof window === 'undefined') return;
    try {
      (window as any).__iswiNative?.[method]?.();
    } catch {
      // ignore native settings failures
    }
  };

  const loadZkidSetupStatus = async () => {
    setZkidError('');
    setZkidLoading(true);
    try {
      const backend = await fetchZkidStatus();
      const localEnrolledAt =
        typeof window === 'undefined'
          ? ''
          : window.localStorage.getItem(ZKID_LOCAL_ENROLLED_AT_KEY) || '';
      const capability = await getZkidCapabilityStatus();
      let device = capability;

      if (capability.platform === 'android') {
        const deviceCheck = await reportZkidDeviceCheck(capability);
        device = {
          ...capability,
          supported: deviceCheck.data.supported,
          attestationAvailable: deviceCheck.data.attestationAvailable,
          attestationVerified: Boolean(deviceCheck.data.attestation?.verified),
          reason: deviceCheck.data.reason || deviceCheck.data.attestation?.reason || capability.reason,
        };
      }

      setZkidSetup({
        backend: backend.data,
        device,
        localEnrolledAt,
      });
    } catch (err: any) {
      setZkidError(err?.message || 'Unable to read ZKID setup status.');
    } finally {
      setZkidLoading(false);
    }
  };

  const runZkidBiometricSetup = async () => {
    setZkidError('');
    setSuccess('');
    setZkidLoading(true);
    try {
      if (!isNativeZkidApp()) {
        throw new Error('ZKID biometric setup must be completed inside the Iswi-Linc Android app.');
      }
      const tokenResponse = await auth.currentZkidSetupToken();
      if (!tokenResponse.data.needsZkidSetup) {
        const enrolledAt = new Date().toISOString();
        window.localStorage.setItem(ZKID_LOCAL_ENROLLED_AT_KEY, enrolledAt);
        setZkidSetup((prev) => ({ ...prev, localEnrolledAt: enrolledAt }));
        setSuccess('ZKID biometrics are already set up for this account.');
        await loadZkidSetupStatus();
        await checkAuth();
        return;
      }

      const setupToken = tokenResponse.data.zkidSetupToken;
      if (!setupToken) throw new Error('Unable to start biometric setup for this account.');
      await completeZkidEnrollment(setupToken);
      const enrolledAt = new Date().toISOString();
      window.localStorage.setItem(ZKID_LOCAL_ENROLLED_AT_KEY, enrolledAt);
      setZkidSetup((prev) => ({ ...prev, localEnrolledAt: enrolledAt }));
      setSuccess('ZKID biometric setup completed. Civic interactions are now unlocked on this account.');
      await loadZkidSetupStatus();
      await checkAuth();
    } catch (err: any) {
      setZkidError(err?.message || 'ZKID biometric setup was not completed.');
    } finally {
      setZkidLoading(false);
    }
  };

  const resetZkidLocalSetup = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(ZKID_LOCAL_ENROLLED_AT_KEY);
    }
    setZkidSetup((prev) => ({ ...prev, localEnrolledAt: '' }));
    setSuccess('Local ZKID setup marker reset on this device.');
  };

  const loadNodeStatus = async () => {
    setNodeStatusError('');
    if (typeof window === 'undefined') return;
    const native = (window as any).__iswiNative;
    const desktop = (window as any).iswiDesktop;
    if (!native?.getNodeStatus && !desktop?.getNodeStatus) {
      setNodeStatus(null);
      setNodeStatusError('The Iswi-Linc node is only available inside the Android and desktop apps.');
      return;
    }
    try {
      const raw = native?.getNodeStatus ? native.getNodeStatus() : await desktop.getNodeStatus();
      const parsed = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw as AndroidNodeStatus;
      setNodeStatus(parsed);
      if (parsed?.available === false) {
        setNodeStatusError('The native node service is not available in this build.');
      }
    } catch {
      setNodeStatus(null);
      setNodeStatusError('Unable to read Iswi-Linc node status.');
    }
  };

  const setNodeEnabled = async (enabled: boolean) => {
    setNodeStatusError('');
    if (typeof window === 'undefined') return;
    const native = (window as any).__iswiNative;
    const desktop = (window as any).iswiDesktop;
    if (!native?.setNodeEnabled && !desktop?.setNodeEnabled) {
      setNodeStatusError('The Iswi-Linc node is only available inside the Android and desktop apps.');
      return;
    }
    try {
      const raw = native?.setNodeEnabled ? native.setNodeEnabled(enabled) : await desktop.setNodeEnabled(enabled);
      const parsed = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw as AndroidNodeStatus;
      setNodeStatus(parsed);
      window.setTimeout(loadNodeStatus, 1200);
    } catch {
      setNodeStatusError(enabled ? 'Unable to enable the node.' : 'Unable to disable the node.');
    }
  };

  const syncNodeNow = async () => {
    setNodeStatusError('');
    if (typeof window === 'undefined') return;
    const native = (window as any).__iswiNative;
    const desktop = (window as any).iswiDesktop;
    if (!native?.syncNodeNow && !desktop?.syncNodeNow) {
      setNodeStatusError('The Iswi-Linc node is only available inside the Android and desktop apps.');
      return;
    }
    try {
      const raw = native?.syncNodeNow ? native.syncNodeNow() : await desktop.syncNodeNow();
      const parsed = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw as AndroidNodeStatus;
      setNodeStatus(parsed);
      window.setTimeout(loadNodeStatus, 1500);
    } catch {
      setNodeStatusError('Unable to start a node sync.');
    }
  };

  const openNodeExplorer = () => {
    if (typeof window === 'undefined') return;
    const chainUrl = nodeStatus?.chainUrl || '';
    const explorerBase = chainUrl.includes('staging-chain.iswi.co.za')
      ? 'https://staging-chain.iswi.co.za'
      : 'https://chain.iswi.co.za';
    const explorerUrl = `${explorerBase}/nodes`;
    const desktop = (window as any).iswiDesktop;
    if (desktop?.openExternal) {
      desktop.openExternal(explorerUrl);
      return;
    }
    window.open(explorerUrl, '_blank', 'noopener,noreferrer');
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setIsUploadingAvatar(true);
    setError('');
    setSuccess('');

    try {
      const response = await users.uploadAvatar(file);
      updateUser(response.data);
      setSuccess('Avatar updated successfully!');
    } catch (err: any) {
      setError(err.message || 'Failed to upload avatar');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be smaller than 5MB');
      return;
    }

    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file');
      return;
    }

    setIsUploadingCover(true);
    setError('');
    setSuccess('');

    try {
      const response = await users.uploadCoverImage(file);
      updateUser(response.data);
      setSuccess('Cover image updated successfully!');
    } catch (err: any) {
      setError(err.message || 'Failed to upload cover image');
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!confirm('Are you sure you want to remove your avatar?')) return;

    setIsUploadingAvatar(true);
    setError('');
    setSuccess('');

    try {
      const response = await users.removeAvatar();
      updateUser(response.data);
      setSuccess('Avatar removed successfully!');
    } catch (err: any) {
      setError(err.message || 'Failed to remove avatar');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsLoading(true);

    try {
      const response = await users.updateProfile(profileForm);
      updateUser(response.data);
      setSuccess('Profile updated successfully!');
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    if (passwordForm.newPassword.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setIsLoading(true);

    try {
      await auth.changePassword(passwordForm.currentPassword, passwordForm.newPassword);
      setSuccess('Password changed successfully!');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err: any) {
      setError(err.message || 'Failed to change password');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  const checkAdminUserDeletionReadiness = async () => {
    const identifier = adminUserIdentifier.trim();
    if (!identifier) {
      setAdminUserError('Enter an email, username, or user ID.');
      return;
    }

    setAdminUserLoading(true);
    setAdminUserError('');
    setAdminUserMessage('');
    try {
      const result = await adminUsers.deleteReadiness(identifier);
      setAdminUserReadiness(result.data);
    } catch (err: any) {
      setAdminUserReadiness(null);
      setAdminUserError(err?.message || 'Unable to check user reset readiness.');
    } finally {
      setAdminUserLoading(false);
    }
  };

  const canCreateVouch = Boolean(
    user?.role === 'SUPERUSER' ||
      (user?.emailVerified && user?.identityVerificationStatus === 'APPROVED' && user?.identityVerifiedAt)
  );

  const loadVouchTokens = async () => {
    setVouchError('');
    setVouchLoading(true);
    try {
      const response = await identityVerification.listVouchTokens();
      setVouchTokens(response.data || []);
    } catch (err: any) {
      setVouchError(err?.message || 'Unable to load vouch tokens.');
    } finally {
      setVouchLoading(false);
    }
  };

  const createVouchToken = async () => {
    const email = vouchEmail.trim();
    if (!email) {
      setVouchError('Enter your friend\'s email.');
      return;
    }
    setVouchError('');
    setCreatedVouchToken(null);
    setVouchLoading(true);
    try {
      const response = await identityVerification.createVouchToken(email);
      setCreatedVouchToken(response.data);
      setVouchEmail('');
      await loadVouchTokens();
    } catch (err: any) {
      setVouchError(err?.message || 'Unable to create vouch token.');
    } finally {
      setVouchLoading(false);
    }
  };

  const copyVouchToken = async (token?: string) => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setSuccess('Vouch token copied.');
    } catch {
      setVouchError('Unable to copy token on this device.');
    }
  };

  const revokeVouchToken = async (tokenId: string) => {
    setVouchError('');
    setVouchLoading(true);
    try {
      await identityVerification.revokeVouchToken(tokenId);
      await loadVouchTokens();
    } catch (err: any) {
      setVouchError(err?.message || 'Unable to revoke vouch token.');
    } finally {
      setVouchLoading(false);
    }
  };
  const deleteReusableTestUser = async () => {
    const identifier = adminUserIdentifier.trim();
    if (!identifier) return;
    if (!adminUserReadiness?.canDelete) {
      setAdminUserError('This user cannot be reset/deleted.');
      return;
    }

    setAdminUserLoading(true);
    setAdminUserError('');
    setAdminUserMessage('');
    try {
      const result = await adminUsers.deleteReusableTestUser(identifier);
      setAdminUserReadiness(null);
      setAdminUserIdentifier('');
      setAdminUserMessage(
        `${result.data.reusableEmail} (@${result.data.reusableUsername}) was deleted. That exact email and username can be used for a fresh signup test.`
      );
    } catch (err: any) {
      setAdminUserError(err?.message || 'Unable to reset/delete this user.');
    } finally {
      setAdminUserLoading(false);
    }
  };

  const tabs = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'account', label: 'Account', icon: Shield },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'identity', label: 'Identity Verification', icon: IdCard },
    { id: 'vouch', label: 'Vouch for a Friend', icon: UserPlus },
    { id: 'zkid', label: 'ZKID Biometrics', icon: Fingerprint },
    { id: 'call-readiness', label: 'Android Call Readiness', icon: Bell },
    { id: 'node', label: 'Iswi-Linc Verification Node', icon: Server },
    { id: 'privacy', label: 'Privacy', icon: Eye },
    { id: 'ads', label: 'Ads', icon: BarChart2 },
    ...(user?.role === 'SUPERUSER' ? [{ id: 'identity-review' as SettingsTab, label: 'Identity Review', icon: ClipboardCheck }] : []),
    ...(user?.role === 'SUPERUSER' ? [{ id: 'user-reset' as SettingsTab, label: 'User Reset', icon: Trash2 }] : []),
  ];
  const activeTabMeta = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];
  const ActiveTabIcon = activeTabMeta.icon;
  const renderAndroidCallReadinessCard = () => (
    <Card>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Android Call Readiness</h2>
          <p className="text-sm text-muted-foreground">
            Native incoming-call permissions and full-screen status.
          </p>
        </div>
        <Button type="button" size="sm" variant="secondary" onClick={loadCallReadiness}>
          Refresh
        </Button>
      </div>

      {callReadinessError ? (
        <p className="mt-4 rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
          {callReadinessError}
        </p>
      ) : callReadiness ? (
        <div className="mt-4 space-y-3">
          {[
            ['Full-screen incoming-call UI', callReadiness.canUseFullScreenIntent],
            ['Notifications enabled', callReadiness.notificationsEnabled],
            ['Notification permission granted', callReadiness.notificationPermissionGranted],
            ['Phone-call service permission', callReadiness.manageOwnCallsGranted],
            ['Battery unrestricted/ignored', callReadiness.batteryOptimizationsIgnored],
          ].map(([label, value]) => (
            <div key={String(label)} className="flex items-center justify-between gap-3 rounded-lg bg-muted/30 p-3">
              <span className="text-sm text-foreground">{label}</span>
              <span
                className={clsx(
                  'rounded-full px-2.5 py-1 text-xs font-semibold',
                  value
                    ? 'bg-[#DBFFE7] text-[#309113]'
                    : 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-200'
                )}
              >
                {value ? 'Allowed' : 'Blocked'}
              </span>
            </div>
          ))}
          <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-3">
            <Button type="button" size="sm" variant="secondary" onClick={() => callNativeSetting('openFullScreenIntentSettings')}>
              Full-screen
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => callNativeSetting('openAppNotificationSettings')}>
              Notifications
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => callNativeSetting('openBatterySettings')}>
              Battery
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            SDK {callReadiness.sdk ?? 'unknown'} - Channel {callReadiness.callChannelId ?? 'not created'} - Importance {callReadiness.callChannelImportance ?? 'unknown'}
          </p>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Tap Refresh to check Android call readiness.</p>
      )}
    </Card>
  );

  if (!user) return null;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-2 sm:px-4">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center">
              <Settings className="w-6 h-6 text-muted-foreground" />
            </div>
            <h1 className="text-2xl font-display font-bold text-[#3C6F4D]">Settings</h1>
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setSettingsMenuOpen((open) => !open)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              <ActiveTabIcon className="h-4 w-4 text-[#30AD08]" />
              {activeTabMeta.label}
              <ChevronDown className={clsx('h-4 w-4 text-muted-foreground transition-transform', settingsMenuOpen && 'rotate-180')} />
            </button>
            {settingsMenuOpen && (
              <div className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-border bg-card p-2 shadow-xl">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id as SettingsTab);
                      setSettingsMenuOpen(false);
                    }}
                    className={clsx(
                      'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                      activeTab === tab.id
                        ? 'bg-primary/10 text-primary'
                        : 'text-foreground hover:bg-muted'
                    )}
                  >
                    <tab.icon className="h-4 w-4" />
                    {tab.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    handleLogout();
                  }}
                  className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-red-500 transition-colors hover:bg-red-500/10"
                >
                  <img src={isDark ? '/nav/logout_a_drk.png' : '/nav/logout_a.png'} alt="" className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>

        <div>
          {/* Content */}
          <div className="min-w-0">
            {success && (
              <div className="mb-6 p-4 bg-primary/10 border border-primary/20 rounded-xl text-primary text-sm">
                {success}
              </div>
            )}

            {error && (
              <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">
                {error}
              </div>
            )}

            {/* Profile Tab */}
            {activeTab === 'profile' && (
              <Card>
                <h2 className="text-lg font-semibold text-foreground mb-6">Edit Profile</h2>

                {/* Cover Image */}
                <div className="mb-8">
                  <div
                    className="relative h-40 rounded-2xl overflow-hidden border border-border bg-muted"
                    style={
                      user.coverImage
                        ? {
                            backgroundImage: `url(${user.coverImage})`,
                            backgroundSize: 'cover',
                            backgroundPosition: 'center',
                          }
                        : undefined
                    }
                  >
                    <label
                      htmlFor="cover-upload"
                      className="absolute bottom-3 right-3 p-2 bg-primary rounded-full text-white hover:bg-primary transition-all cursor-pointer shadow-lg"
                    >
                      <Camera className="w-4 h-4" />
                      <input
                        id="cover-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleCoverUpload}
                        className="hidden"
                        disabled={isUploadingCover}
                      />
                    </label>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Cover image (recommended 1600x900, max 5MB)
                  </p>
                </div>

                {/* Avatar */}
                <div className="flex items-center gap-6 mb-8">
                  <div className="relative">
                    <Avatar src={user.avatar} name={user.displayName} size="xl" className="w-24 h-24" />
                    <label
                      htmlFor="avatar-upload"
                      className="absolute bottom-0 right-0 p-2 bg-primary rounded-full text-white hover:bg-primary transition-all cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <input
                        id="avatar-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarUpload}
                        className="hidden"
                        disabled={isUploadingAvatar}
                      />
                    </label>
                  </div>
                  <div>
                    <p className="font-medium text-foreground">{user.displayName}</p>
                    <p className="text-sm text-muted-foreground">@{user.username}</p>
                    <div className="flex gap-2 mt-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => document.getElementById('avatar-upload')?.click()}
                        isLoading={isUploadingAvatar}
                      >
                        Change Avatar
                      </Button>
                      {user.avatar && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleRemoveAvatar}
                          isLoading={isUploadingAvatar}
                          className="text-red-400 hover:text-red-300"
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      Max 5MB - JPG, PNG, GIF
                    </p>
                  </div>
                </div>

                <form onSubmit={handleProfileSave} className="space-y-6">
                  <Input
                    label="Display Name"
                    value={profileForm.displayName}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, displayName: e.target.value }))
                    }
                    required
                  />

                  <div>
                    <label className="block text-sm font-medium text-muted-foreground mb-2">Bio</label>
                    <textarea
                      value={profileForm.bio}
                      onChange={(e) =>
                        setProfileForm((prev) => ({ ...prev, bio: e.target.value }))
                      }
                      placeholder="Tell us about yourself..."
                      rows={3}
                      maxLength={160}
                      className="input-field resize-none"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      {profileForm.bio.length}/160 characters
                    </p>
                  </div>

                  <Input
                    label="Location"
                    value={profileForm.location}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, location: e.target.value }))
                    }
                    placeholder="City, Country"
                  />

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">Time Zone</label>
                    <select
                      value={profileForm.timeZone}
                      onChange={(e) =>
                        setProfileForm((prev) => ({ ...prev, timeZone: e.target.value }))
                      }
                      className="w-full rounded-xl border border-border bg-input px-4 py-3 text-foreground"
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

                  <Input
                    label="Website"
                    type="url"
                    value={profileForm.website}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, website: e.target.value }))
                    }
                    placeholder="https://example.com"
                  />

                  <div className="flex justify-end pt-4 border-t border-border">
                    <Button type="submit" isLoading={isLoading}>
                      <Save className="w-4 h-4 mr-2" />
                      Save Changes
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {/* Account Tab */}
            {activeTab === 'account' && (
              <div className="space-y-6">
                {/* Email */}
                <Card>
                  <h2 className="text-lg font-semibold text-foreground mb-4">Email Address</h2>
                  <p className="text-muted-foreground mb-4">{user.email}</p>
                  <Button variant="secondary" size="sm">
                    Change Email
                  </Button>
                </Card>

                {/* Password */}
                <Card>
                  <h2 className="text-lg font-semibold text-foreground mb-6">Change Password</h2>
                  <form onSubmit={handlePasswordChange} className="space-y-4">
                    <div className="relative">
                      <Input
                        label="Current Password"
                        type={showPasswords ? 'text' : 'password'}
                        value={passwordForm.currentPassword}
                        onChange={(e) =>
                          setPasswordForm((prev) => ({
                            ...prev,
                            currentPassword: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>

                    <Input
                      label="New Password"
                      type={showPasswords ? 'text' : 'password'}
                      value={passwordForm.newPassword}
                      onChange={(e) =>
                        setPasswordForm((prev) => ({
                          ...prev,
                          newPassword: e.target.value,
                        }))
                      }
                      required
                    />

                    <Input
                      label="Confirm New Password"
                      type={showPasswords ? 'text' : 'password'}
                      value={passwordForm.confirmPassword}
                      onChange={(e) =>
                        setPasswordForm((prev) => ({
                          ...prev,
                          confirmPassword: e.target.value,
                        }))
                      }
                      required
                    />

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showPasswords}
                        onChange={(e) => setShowPasswords(e.target.checked)}
                        className="w-4 h-4 rounded border-border bg-muted text-primary"
                      />
                      <span className="text-sm text-muted-foreground">Show passwords</span>
                    </label>

                    <div className="flex justify-end pt-4 border-t border-border">
                      <Button type="submit" isLoading={isLoading}>
                        Update Password
                      </Button>
                    </div>
                  </form>
                </Card>

                {/* Danger Zone */}
                <Card className="border-red-500/20">
                  <h2 className="text-lg font-semibold text-red-400 mb-4">Danger Zone</h2>
                  <p className="text-muted-foreground mb-4">
                    Once you delete your account, there is no going back. Your profile and personal data will be removed. Your posts, votes, and comments will remain.
                  </p>
                  {!showDeleteConfirm ? (
                    <Button variant="danger" size="sm" onClick={() => setShowDeleteConfirm(true)}>
                      Delete Account
                    </Button>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-sm font-medium text-red-400">Are you sure? This cannot be undone.</p>
                      <div className="flex gap-3">
                        <Button
                          variant="danger"
                          size="sm"
                          isLoading={isDeleting}
                          onClick={async () => {
                            setIsDeleting(true);
                            try {
                              await deleteAccount();
                              router.push('/');
                            } catch {
                              setIsDeleting(false);
                              setShowDeleteConfirm(false);
                              setError('Failed to delete account. Please try again.');
                            }
                          }}
                        >
                          Yes, delete my account
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setShowDeleteConfirm(false)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              </div>
            )}

            {/* Notifications Tab */}
            {activeTab === 'notifications' && (
              <div className="space-y-4">
                <Card>
                  <h2 className="text-lg font-semibold text-foreground mb-6">
                    Notification Preferences
                  </h2>
                  <div className="space-y-4">
                    {[
                      { id: 'yays', label: 'Yays on your content', desc: 'When someone yays your posts, primers, or propositions' },
                      { id: 'comments', label: 'Comments', desc: 'When someone comments on your content' },
                      { id: 'follows', label: 'New followers', desc: 'When someone follows you' },
                      { id: 'memos', label: 'Direct memos', desc: 'When you receive a new memo' },
                      { id: 'votes', label: 'Proposition updates', desc: 'When voting ends on propositions you participated in' },
                      { id: 'primer', label: 'Primer conversions', desc: 'When your primer becomes a proposition' },
                    ].map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between p-4 bg-muted/30 rounded-xl"
                      >
                        <div>
                          <p className="font-medium text-foreground">{item.label}</p>
                          <p className="text-sm text-muted-foreground">{item.desc}</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" className="sr-only peer" defaultChecked />
                          <div className="w-11 h-6 bg-muted peer-focus:ring-2 peer-focus:ring-primary rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
                        </label>
                      </div>
                    ))}
                  </div>
                </Card>

              </div>
            )}

            {/* Identity Verification Tab */}
            {activeTab === 'identity' && (
              <IdentityVerificationSettings />
            )}

            {/* Vouch for a Friend Tab */}
            {activeTab === 'vouch' && (
              <div className="space-y-4">
                <Card>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-lg font-semibold text-foreground">Vouch for a Friend</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Create a temporary token for someone who needs a regional vouch during identity review.
                      </p>
                    </div>
                    <Button type="button" size="sm" variant="secondary" onClick={loadVouchTokens} isLoading={vouchLoading}>
                      Refresh
                    </Button>
                  </div>

                  {!canCreateVouch ? (
                    <p className="mt-4 rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
                      Your identity must be approved before you can vouch for another user.
                    </p>
                  ) : (
                    <div className="mt-5 space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                        <Input
                          label="Friend email"
                          type="email"
                          value={vouchEmail}
                          onChange={(event) => setVouchEmail(event.target.value)}
                          placeholder="friend@example.com"
                        />
                        <Button type="button" onClick={createVouchToken} isLoading={vouchLoading}>
                          <UserPlus className="mr-2 h-4 w-4" /> Create token
                        </Button>
                      </div>

                      {vouchError ? (
                        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">
                          {vouchError}
                        </p>
                      ) : null}

                      {createdVouchToken?.token ? (
                        <div className="rounded-xl border border-primary/25 bg-primary/10 p-4">
                          <p className="text-sm font-medium text-foreground">Share this token once</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            It expires {new Date(createdVouchToken.expiresAt).toLocaleString()} and is shown only now.
                          </p>
                          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                            <code className="min-w-0 flex-1 break-all rounded-lg bg-background px-3 py-2 text-sm text-foreground">
                              {createdVouchToken.token}
                            </code>
                            <Button type="button" size="sm" variant="secondary" onClick={() => copyVouchToken(createdVouchToken.token)}>
                              <Copy className="mr-2 h-4 w-4" /> Copy
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </Card>

                <Card>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-base font-semibold text-foreground">Your vouch tokens</h3>
                    <span className="text-xs text-muted-foreground">{vouchTokens.length} total</span>
                  </div>
                  <div className="mt-4 space-y-2">
                    {vouchTokens.length === 0 ? (
                      <p className="rounded-lg bg-muted/30 p-3 text-sm text-muted-foreground">No vouch tokens yet.</p>
                    ) : vouchTokens.map((token) => {
                      const expired = new Date(token.expiresAt).getTime() <= Date.now();
                      const active = token.status === 'ACTIVE' && !token.revokedAt && !token.redeemedAt && !expired;
                      return (
                        <div key={token.id} className="rounded-xl border border-border bg-muted/20 p-3">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0">
                              <p className="font-medium text-foreground">{token.targetEmail}</p>
                              <p className="text-xs text-muted-foreground">
                                Created {new Date(token.createdAt).toLocaleString()} - Expires {new Date(token.expiresAt).toLocaleString()}
                              </p>
                              {token.redeemedAt ? <p className="text-xs text-primary">Redeemed {new Date(token.redeemedAt).toLocaleString()}</p> : null}
                              {token.revokedAt ? <p className="text-xs text-red-500">Revoked {new Date(token.revokedAt).toLocaleString()}</p> : null}
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className={clsx(
                                'rounded-full px-2.5 py-1 text-xs font-semibold',
                                active ? 'bg-[#DBFFE7] text-[#309113]' : 'bg-muted text-muted-foreground'
                              )}>
                                {expired && token.status === 'ACTIVE' ? 'EXPIRED' : token.status}
                              </span>
                              {active ? (
                                <Button type="button" size="sm" variant="secondary" onClick={() => revokeVouchToken(token.id)} isLoading={vouchLoading}>
                                  Revoke
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              </div>
            )}
            {/* ZKID Biometrics Tab */}
            {activeTab === 'zkid' && (
              <div className="space-y-4">
                <Card>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-lg font-semibold text-foreground">ZKID Biometrics</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Set up this device for ZKID sign-in by checking device attestation and confirming Android biometrics.
                      </p>
                    </div>
                    <Button type="button" size="sm" variant="secondary" onClick={loadZkidSetupStatus} isLoading={zkidLoading}>
                      Refresh
                    </Button>
                  </div>

                  {zkidError ? (
                    <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-500">
                      {zkidError}
                    </p>
                  ) : null}

                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      ['ZKID backend', zkidSetup.backend?.enabled],
                      ['Enrollment required', zkidSetup.backend?.enrollmentRequired],
                      ['Physical device', zkidSetup.device?.isPhysicalDevice],
                      ['Camera', zkidSetup.device?.hasCamera],
                      ['Biometric hardware', zkidSetup.device?.hasBiometricHardware],
                      ['Biometric enrolled in Android', zkidSetup.device?.hasBiometricEnrollment],
                      ['Device attestation verified', zkidSetup.device?.attestationVerified],
                      ['Android app', zkidSetup.device?.platform === 'android'],
                    ].map(([label, value]) => (
                      <div key={String(label)} className="flex items-center justify-between gap-3 rounded-lg bg-muted/30 p-3">
                        <span className="text-sm text-foreground">{label}</span>
                        <span
                          className={clsx(
                            'rounded-full px-2.5 py-1 text-xs font-semibold',
                            value
                              ? 'bg-[#DBFFE7] text-[#309113]'
                              : 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-200'
                          )}
                        >
                          {value ? 'Ready' : 'Needed'}
                        </span>
                      </div>
                    ))}
                  </div>

                  {zkidSetup.device?.reason ? (
                    <p className={clsx(
                      'mt-4 rounded-lg p-3 text-sm',
                      zkidSetup.device.supported
                        ? 'bg-[#DBFFE7] text-[#309113] dark:bg-[#12351d] dark:text-[#92DA92]'
                        : 'bg-muted/40 text-muted-foreground'
                    )}>
                      {zkidSetup.device.reason}
                    </p>
                  ) : null}

                  <div className="mt-5 rounded-xl bg-muted/30 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-medium text-foreground">This device</p>
                        <p className="text-sm text-muted-foreground">
                          {zkidSetup.localEnrolledAt
                            ? `Biometric check completed ${new Date(zkidSetup.localEnrolledAt).toLocaleString()}.`
                            : 'No local ZKID biometric check has been completed on this device yet.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" onClick={runZkidBiometricSetup} isLoading={zkidLoading}>
                          Set up biometrics
                        </Button>
                        <Button type="button" size="sm" variant="secondary" onClick={resetZkidLocalSetup}>
                          Reset
                        </Button>
                      </div>
                    </div>
                  </div>

                  <p className="mt-4 text-xs text-muted-foreground">
                    Android manages fingerprint and face enrollment in system settings. Iswi-Linc only verifies that Android accepted the biometric challenge for this app.
                  </p>
                </Card>
              </div>
            )}

            {/* Android Call Readiness Tab */}
            {activeTab === 'call-readiness' && (
              <div className="space-y-4">
                {renderAndroidCallReadinessCard()}
              </div>
            )}

            {/* Iswi-Linc Node Tab */}
            {activeTab === 'node' && (
              <div className="space-y-4">
                <Card>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-lg font-semibold text-foreground">Iswi-Linc Verification Node</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Let this {nodeDeviceLabel} keep a local copy of chain headers, verify the hash chain, and report an Iswi-Linc node heartbeat.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="secondary" onClick={loadNodeStatus}>
                        Refresh
                      </Button>
                      <Button type="button" size="sm" onClick={syncNodeNow} disabled={!nodeStatus?.enabled}>
                        Sync now
                      </Button>
                      <Button type="button" size="sm" variant="secondary" onClick={openNodeExplorer}>
                        View network
                      </Button>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-4 rounded-xl bg-muted/30 p-4">
                    <div>
                      <p className="font-medium text-foreground">Node function</p>
                      <p className="text-sm text-muted-foreground">
                        {nodeStatus?.enabled ? 'Running as part of Iswi-Linc.' : 'Disabled on this device.'}
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={Boolean(nodeStatus?.enabled)}
                        onChange={(event) => setNodeEnabled(event.target.checked)}
                      />
                      <div className="w-11 h-6 bg-muted peer-focus:ring-2 peer-focus:ring-primary rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
                    </label>
                  </div>

                  {nodeStatusError ? (
                    <p className="mt-4 rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
                      {nodeStatusError}
                    </p>
                  ) : nodeStatus ? (
                    <div className="mt-4 space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <div className="rounded-xl bg-muted/30 p-4">
                          <p className="text-xs uppercase text-muted-foreground">Node</p>
                          <p className="mt-1 text-xl font-semibold text-foreground">{nodeStatus.enabled ? 'Enabled' : 'Disabled'}</p>
                        </div>
                        <div className="rounded-xl bg-muted/30 p-4">
                          <p className="text-xs uppercase text-muted-foreground">Chain</p>
                          <p className="mt-1 text-xl font-semibold text-foreground">{nodeStatus.valid === false ? 'Invalid' : 'Valid'}</p>
                        </div>
                        <div className="rounded-xl bg-muted/30 p-4">
                          <p className="text-xs uppercase text-muted-foreground">Headers</p>
                          <p className="mt-1 text-xl font-semibold text-foreground">{nodeStatus.headerCount ?? 0}</p>
                        </div>
                        <div className="rounded-xl bg-muted/30 p-4">
                          <p className="text-xs uppercase text-muted-foreground">Tip</p>
                          <p className="mt-1 text-xl font-semibold text-foreground">{nodeStatus.tipIndex ?? -1}</p>
                        </div>
                      </div>

                      {nodeStatus.lastError ? (
                        <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-500">
                          {nodeStatus.lastError}
                        </p>
                      ) : (
                        <p className="rounded-lg bg-[#DBFFE7] p-3 text-sm text-[#309113] dark:bg-[#12351d] dark:text-[#92DA92]">
                          {nodeStatus.syncing ? 'Sync running...' : 'No node errors reported.'}
                        </p>
                      )}

                      <div className="grid grid-cols-1 gap-3 text-xs text-muted-foreground md:grid-cols-2">
                        <div className="rounded-xl bg-muted/30 p-3">
                          <p className="uppercase tracking-wide">Node ID</p>
                          <p className="mt-1 break-all text-foreground">{nodeStatus.nodeId || 'not created'}</p>
                        </div>
                        <div className="rounded-xl bg-muted/30 p-3">
                          <p className="uppercase tracking-wide">Chain URL</p>
                          <p className="mt-1 break-all text-foreground">{nodeStatus.chainUrl || 'not configured'}</p>
                        </div>
                        <div className="rounded-xl bg-muted/30 p-3">
                          <p className="uppercase tracking-wide">Last sync</p>
                          <p className="mt-1 text-foreground">
                            {nodeStatus.lastSyncAt
                              ? new Date(nodeStatus.lastSyncAt).toLocaleString()
                              : 'not yet synced'}
                          </p>
                        </div>
                        <div className="rounded-xl bg-muted/30 p-3">
                          <p className="uppercase tracking-wide">Local store hash</p>
                          <p className="mt-1 break-all text-foreground">{nodeStatus.storeHash || 'not available'}</p>
                        </div>
                        <div className="rounded-xl bg-muted/30 p-3">
                          <p className="uppercase tracking-wide">Sync interval</p>
                          <p className="mt-1 text-foreground">
                            {nodeStatus.intervalMs ? `${Math.round(nodeStatus.intervalMs / 1000)} seconds` : 'not configured'}
                          </p>
                        </div>
                        <div className="rounded-xl bg-muted/30 p-3">
                          <p className="uppercase tracking-wide">Tamper check</p>
                          <p className="mt-1 text-foreground">
                            {nodeStatus.tampered == null ? 'No tampering detected' : `Mismatch at block #${nodeStatus.tampered}`}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl bg-muted/30 p-4 text-sm text-muted-foreground">
                      <p>Choose Iswi-Linc Verification Node from this Settings menu, then tap Refresh to check node status.</p>
                      <p className="mt-2">In the Windows desktop app this panel controls the integrated local verification node.</p>
                    </div>
                  )}
                </Card>
              </div>
            )}

            {/* Privacy Tab */}
            {activeTab === 'privacy' && (
              <Card>
                <h2 className="text-lg font-semibold text-foreground mb-6">Privacy Settings</h2>
                <div className="space-y-4">
                  {[
                    { id: 'private', label: 'Private account', desc: 'Only approved followers can see your content' },
                    { id: 'activity', label: 'Show activity status', desc: 'Let others see when you were last active' },
                    { id: 'readReceipts', label: 'Read receipts', desc: 'Let others know when you\'ve read their memos' },
                  ].map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-4 bg-muted/30 rounded-xl"
                    >
                      <div>
                        <p className="font-medium text-foreground">{item.label}</p>
                        <p className="text-sm text-muted-foreground">{item.desc}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" className="sr-only peer" />
                        <div className="w-11 h-6 bg-muted peer-focus:ring-2 peer-focus:ring-primary rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
                      </label>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* Identity Review Tab */}
            {activeTab === 'identity-review' && user?.role === 'SUPERUSER' && (
              <AdminIdentityReviewSettings />
            )}

            {/* User Reset Tab */}
            {activeTab === 'user-reset' && user?.role === 'SUPERUSER' && (
              <Card>
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-foreground">User Reset</h2>
                  <p className="text-sm text-muted-foreground">
                    Delete test users with no interactions so their email can be reused through the full signup flow.
                  </p>
                </div>

                <div className="space-y-4">
                  {adminUserMessage ? (
                    <div className="rounded-lg bg-[#DBFFE7] p-3 text-sm text-[#309113]">
                      {adminUserMessage}
                    </div>
                  ) : null}
                  {adminUserError ? (
                    <div className="rounded-lg bg-red-100 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">
                      {adminUserError}
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <Input
                      value={adminUserIdentifier}
                      onChange={(event) => {
                        setAdminUserIdentifier(event.target.value);
                        setAdminUserReadiness(null);
                      }}
                      placeholder="Email, username, or user ID"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={checkAdminUserDeletionReadiness}
                      isLoading={adminUserLoading}
                    >
                      Check
                    </Button>
                  </div>

                  {adminUserReadiness ? (
                    <div className="rounded-xl border border-border bg-muted/20 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="font-medium text-foreground">
                            @{adminUserReadiness.user.username}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {adminUserReadiness.user.email}
                          </div>
                        </div>
                        <span
                          className={clsx(
                            'w-fit rounded-full px-2.5 py-1 text-xs font-semibold',
                            adminUserReadiness.canDelete
                              ? 'bg-[#DBFFE7] text-[#309113]'
                              : 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-200'
                          )}
                        >
                          {adminUserReadiness.canDelete ? 'Ready to delete' : 'Blocked'}
                        </span>
                      </div>

                      {adminUserReadiness.blockers.length ? (
                        <div className="mt-4">
                          <div className="text-sm font-medium text-foreground">Blocking interactions</div>
                          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                            {adminUserReadiness.blockers.map((blocker) => (
                              <li key={blocker}>{blocker}</li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="mt-4 text-sm text-muted-foreground">
                          This will remove profile, auth, notification, verification, ZKID, membership, and social graph data.
                        </p>
                      )}

                      <div className="mt-4 flex justify-end">
                        <Button
                          type="button"
                          variant="danger"
                          disabled={!adminUserReadiness.canDelete}
                          isLoading={adminUserLoading}
                          onClick={deleteReusableTestUser}
                        >
                          Delete test user
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </Card>
            )}

            {/* Ads Tab */}
            {activeTab === 'ads' && (
              <Card>
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">Ad Analytics</h2>
                    <p className="text-sm text-muted-foreground">Track the performance of your sponsored posts.</p>
                  </div>
                  <Button onClick={() => router.push('/create?type=adpost')}>Create Ad</Button>
                </div>

                {adsLoading && (
                  <div className="text-sm text-muted-foreground">Loading analyticsâ€¦</div>
                )}

                {!adsLoading && user?.role === 'SUPERUSER' && (
                  <div className="space-y-4">
                    {adminAds.length === 0 ? (
                      <div className="text-sm text-muted-foreground">No ads yet.</div>
                    ) : (
                      adminAds.map((ad) => (
                        <div
                          key={ad.id}
                          className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/20 p-4"
                        >
                          <div className="flex items-center gap-3">
                            <Avatar
                              src={ad.author?.avatar}
                              name={ad.author?.displayName || 'User'}
                              size="md"
                            />
                            <div>
                              <div className="font-medium text-foreground">
                                {ad.title || 'Untitled Ad'}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {ad.author?.displayName || 'Unknown'} Â· {ad.status || 'PENDING'}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={clsx(
                                'text-xs font-semibold uppercase tracking-wide px-2 py-1 rounded-full',
                                ad.status === 'APPROVED'
                                  ? 'bg-emerald-500/10 text-emerald-500'
                                  : ad.status === 'REJECTED'
                                    ? 'bg-red-500/10 text-red-500'
                                    : 'bg-yellow-500/10 text-yellow-500'
                              )}
                            >
                              {ad.status || 'PENDING'}
                            </span>
                            <Button
                              size="sm"
                              variant={ad.status === 'APPROVED' ? 'outline' : 'primary'}
                              onClick={async () => {
                                if (!ad.id) return;
                                if (ad.status === 'APPROVED') {
                                  await adposts.reject(ad.id);
                                } else {
                                  await adposts.approve(ad.id);
                                }
                                const refreshed = await adposts.adminList();
                                setAdminAds(refreshed.data || []);
                              }}
                            >
                              {ad.status === 'APPROVED' ? 'Deactivate' : 'Activate'}
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {!adsLoading && user?.role !== 'SUPERUSER' && adsData && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-3 gap-4">
                      <div className="rounded-xl border border-border bg-muted/30 p-4">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">Total Views</div>
                        <div className="text-2xl font-semibold text-foreground">{adsData.totals.views}</div>
                      </div>
                      <div className="rounded-xl border border-border bg-muted/30 p-4">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">Total Clicks</div>
                        <div className="text-2xl font-semibold text-foreground">{adsData.totals.clicks}</div>
                      </div>
                      <div className="rounded-xl border border-border bg-muted/30 p-4">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">CTR</div>
                        <div className="text-2xl font-semibold text-foreground">
                          {adsData.totals.views
                            ? `${((adsData.totals.clicks / adsData.totals.views) * 100).toFixed(1)}%`
                            : '0%'}
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-foreground mb-3">Your Ad Posts</h3>
                      {adsData.ads.length === 0 ? (
                        <div className="text-sm text-muted-foreground">No ad posts yet.</div>
                      ) : (
                        <div className="space-y-3">
                          {adsData.ads.map((ad) => (
                            <div
                              key={ad.id}
                              className="flex flex-col gap-2 rounded-xl border border-border bg-muted/20 p-4"
                            >
                              <div className="flex items-center justify-between">
                                <div className="font-medium text-foreground">
                                  {ad.title || 'Untitled Ad'}
                                </div>
                                <span
                                  className={clsx(
                                    'text-xs font-semibold uppercase tracking-wide px-2 py-1 rounded-full',
                                    ad.status === 'APPROVED'
                                      ? 'bg-emerald-500/10 text-emerald-500'
                                      : ad.status === 'REJECTED'
                                        ? 'bg-red-500/10 text-red-500'
                                        : 'bg-yellow-500/10 text-yellow-500'
                                  )}
                                >
                                  {ad.status || 'PENDING'}
                                </span>
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Views: {ad.viewCount ?? 0} Â· Clicks: {ad.clickCount ?? 0}
                              </div>
                              {ad.linkUrl && (
                                <a
                                  href={ad.linkUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs text-primary underline"
                                >
                                  {ad.linkUrl}
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
