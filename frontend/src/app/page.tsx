import AppLayout from '@/components/layout/AppLayout';
import FeedPage from './feed/page';

export default function HomePage() {
  return (
    <AppLayout showRightSidebar>
      <FeedPage />
    </AppLayout>
  );
}
