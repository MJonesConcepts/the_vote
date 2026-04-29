'use client';

import { useMemo, useState } from 'react';
import { Card } from '@/components/ui';

type SettingsTab = 'account' | 'notifications' | 'performance' | 'privacy' | 'billing';
const settingsTabs: { id: SettingsTab; label: string }[] = [
  { id: 'account', label: 'Account' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'performance', label: 'Performance' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'billing', label: 'Billing' },
];

export default function TheFloorSettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('account');

  const activeTabLabel = useMemo(() => {
    return settingsTabs.find((tab) => tab.id === activeTab)?.label ?? 'Account';
  }, [activeTab]);

  return (
    <div className="flex flex-1 min-h-0">
        <aside className="w-72 flex-shrink-0 border-r border-emerald-900/60 bg-[#0f1a17] h-full overflow-y-auto">
          <div className="p-5 space-y-4">
            <div className="text-xs uppercase text-emerald-200/70">Settings</div>
            <div className="space-y-1">
              {settingsTabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                    activeTab === tab.id
                      ? 'bg-emerald-900/50 text-emerald-50 font-semibold'
                      : 'text-emerald-200/70 hover:text-emerald-50 hover:bg-emerald-900/40'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Content */}
        <main className="flex-1 min-w-0 overflow-y-auto">
          <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
            <div>
              <h1 className="text-2xl font-display font-bold">{activeTabLabel}</h1>
              <p className="text-emerald-200/70 text-sm">
                Manage your The Floor settings.
              </p>
            </div>

            {activeTab === 'account' && (
              <div className="space-y-4">
                <Card className="bg-[#0f1a17] border-emerald-900/70">
                  <h2 className="text-lg font-semibold mb-2">Account details</h2>
                  <p className="text-sm text-emerald-200/70">
                    Update your account info, security, and profile visibility.
                  </p>
                </Card>
                <Card className="bg-[#0f1a17] border-emerald-900/70">
                  <h3 className="text-base font-semibold mb-2">Sign-in & security</h3>
                  <p className="text-sm text-emerald-200/70">
                    Manage password, recovery, and connected devices.
                  </p>
                </Card>
              </div>
            )}

            {activeTab === 'notifications' && (
              <Card className="bg-[#0f1a17] border-emerald-900/70">
                <h2 className="text-lg font-semibold mb-2">Notification preferences</h2>
                <p className="text-sm text-emerald-200/70">
                  Control how and when The Floor notifies you.
                </p>
              </Card>
            )}

            {activeTab === 'performance' && (
              <Card className="bg-[#0f1a17] border-emerald-900/70">
                <h2 className="text-lg font-semibold mb-2">Performance</h2>
                <p className="text-sm text-emerald-200/70">
                  Optimize playback quality and data usage.
                </p>
              </Card>
            )}

            {activeTab === 'privacy' && (
              <Card className="bg-[#0f1a17] border-emerald-900/70">
                <h2 className="text-lg font-semibold mb-2">Privacy</h2>
                <p className="text-sm text-emerald-200/70">
                  Manage visibility, comments, and data controls.
                </p>
              </Card>
            )}

            {activeTab === 'billing' && (
              <Card className="bg-[#0f1a17] border-emerald-900/70">
                <h2 className="text-lg font-semibold mb-2">Billing</h2>
                <p className="text-sm text-emerald-200/70">
                  View plans, invoices, and payment methods.
                </p>
              </Card>
            )}
          </div>
        </main>
    </div>
  );
}
