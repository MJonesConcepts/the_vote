import ProfileClient from './ProfileClient';
import { STATIC_PARAMS } from '@/lib/staticParams';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return STATIC_PARAMS.profiles;
}

export default function ProfilePage() {
  return <ProfileClient />;
}
