import NotificationDetailClient from './NotificationDetailClient';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return [];
}

export default function NotificationDetailsPage() {
  return <NotificationDetailClient />;
}
