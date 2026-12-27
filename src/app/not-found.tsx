import { LazyNotFoundView } from '@/components/LazyNotFoundView';

export const metadata = { title: 'Page not found', robots: { index: false, follow: true } };

export default function NotFound() {
  return <LazyNotFoundView />;
}
