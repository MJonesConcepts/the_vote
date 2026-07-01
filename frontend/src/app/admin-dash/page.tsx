'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart3, ClipboardCheck, Clock3, Home, ShieldAlert, Users } from 'lucide-react';

import { AdminIdentityReviewSettings } from '@/components/settings/AdminIdentityReviewSettings';
import { AdminAuthOnboardingPolicyPanel } from '@/components/admin/AdminAuthOnboardingPolicyPanel';
import { AdminSuspensionPanel } from '@/components/admin/AdminSuspensionPanel';
import { AdminUserResetPanel } from '@/components/admin/AdminUserResetPanel';
import { Button, Card } from '@/components/ui';
import { adminIdentityVerification, type IdentityVerificationCase } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

type QueueSnapshot = {
  pending: IdentityVerificationCase[];
  approved: IdentityVerificationCase[];
  rejected: IdentityVerificationCase[];
};

const emptyQueues: QueueSnapshot = { pending: [], approved: [], rejected: [] };

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading } = useAuthStore();
  const [queues, setQueues] = useState<QueueSnapshot>(emptyQueues);
  const [loadingQueues, setLoadingQueues] = useState(false);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.push('/auth/login');
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!authLoading && isAuthenticated && user?.role !== 'SUPERUSER') router.push('/settings');
  }, [authLoading, isAuthenticated, router, user?.role]);

  useEffect(() => {
    if (user?.role !== 'SUPERUSER') return;
    let cancelled = false;
    setLoadingQueues(true);
    Promise.all([
      adminIdentityVerification.list('PENDING'),
      adminIdentityVerification.list('APPROVED'),
      adminIdentityVerification.list('REJECTED'),
    ])
      .then(([pending, approved, rejected]) => {
        if (cancelled) return;
        setQueues({
          pending: pending.data.cases || [],
          approved: approved.data.cases || [],
          rejected: rejected.data.cases || [],
        });
      })
      .catch(() => {
        if (!cancelled) setQueues(emptyQueues);
      })
      .finally(() => {
        if (!cancelled) setLoadingQueues(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.role]);

  const metrics = useMemo(() => [
    { label: 'Pending reviews', value: queues.pending.length, icon: Clock3, tone: 'text-amber-600' },
    { label: 'Approved cases', value: queues.approved.length, icon: ClipboardCheck, tone: 'text-[#309113]' },
    { label: 'Needs correction', value: queues.rejected.length, icon: ShieldAlert, tone: 'text-red-500' },
    { label: 'Admin actions', value: 4, icon: BarChart3, tone: 'text-primary' },
  ], [queues]);

  if (!user || user.role !== 'SUPERUSER') return null;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-5 lg:px-6">
        <div className="flex flex-col gap-3 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-muted">
                <img src="/nav/admin_a.png" alt="" className="h-7 w-7 dark:hidden" />
                <img src="/nav/admin_a_drk.png" alt="" className="hidden h-7 w-7 dark:block" />
              </div>
              <div>
                <h1 className="text-2xl font-display font-bold text-[#3C6F4D]">Admin Dash</h1>
                <p className="text-sm text-muted-foreground">Clerk review, profile safety, and test-account operations.</p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => router.push('/feed')}>
              <Home className="mr-2 h-4 w-4" /> Home
            </Button>
            <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4" />
              Clerk workspace
            </div>
          </div>
        </div>

        <section className="grid grid-cols-1 gap-3 py-5 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => (
            <Card key={metric.label} className="min-h-[112px]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-muted-foreground">{metric.label}</p>
                  <p className="mt-2 text-3xl font-semibold text-foreground">{loadingQueues ? '-' : metric.value}</p>
                </div>
                <metric.icon className={`h-6 w-6 ${metric.tone}`} />
              </div>
            </Card>
          ))}
        </section>

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,0.65fr)]">
          <div className="min-w-0">
            <AdminIdentityReviewSettings />
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-4">
            <AdminAuthOnboardingPolicyPanel />
            <AdminSuspensionPanel />
            <AdminUserResetPanel />
          </div>
        </section>
      </div>
    </div>
  );
}