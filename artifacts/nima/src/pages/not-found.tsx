import { Link } from 'react-router-dom';
import { Brand } from '@/components/brand';
import { usePageTitle } from '@/hooks/use-page';

export default function NotFound() {
  usePageTitle('الصفحة غير موجودة');
  return (
    <main className="container-page flex min-h-[100dvh] flex-col items-start justify-center gap-6">
      <Brand caption="إنقاذ فائض الطعام" />
      <div>
        <h1 className="text-[32px]">هذه الصفحة غير موجودة</h1>
        <p className="mt-2 text-base text-muted-foreground">
          ربما تغيّر الرابط أو كُتب بشكل غير صحيح.
        </p>
      </div>
      <Link to="/" className="btn btn-primary" data-testid="link-back-home">
        العودة إلى الصفحة الرئيسية
      </Link>
    </main>
  );
}
