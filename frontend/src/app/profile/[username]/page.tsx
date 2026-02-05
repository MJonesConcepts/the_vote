import ProfileClient from './ProfileClient';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return [];
}

export default function ProfilePage() {
  return <ProfileClient />;
}
