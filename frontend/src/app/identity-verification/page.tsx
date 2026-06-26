import { IdentityVerificationSettings } from '@/components/settings/IdentityVerificationSettings';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default function IdentityVerificationPage() {
  return <IdentityVerificationSettings fullScreen />;
}
