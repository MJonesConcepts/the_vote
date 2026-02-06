import NotificationDetailClient from './NotificationDetailClient';
import { STATIC_PARAMS } from '@/lib/staticParams';

export const dynamicParams = false;
export const dynamic = 'error';

export function generateStaticParams() {
  return STATIC_PARAMS.notifications;
}

export default function NotificationDetailsPage() {
  return <NotificationDetailClient />;
}
