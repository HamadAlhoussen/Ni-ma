import { lazy, Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { DashboardSkeleton } from '@/components/kit';
import { ProtectedShell } from '@/components/shell';
import { AuthProvider, queryClient } from '@/lib/auth';
import Landing from '@/pages/landing';
import Login from '@/pages/login';
import NotFound from '@/pages/not-found';

// Dashboards carry the charting library, so visitors to the public page skip it.
const DonorDashboard = lazy(() => import('@/pages/donor'));
const CharityDashboard = lazy(() => import('@/pages/charity'));
const AdminDashboard = lazy(() => import('@/pages/admin'));
const Organizations = lazy(() => import('@/pages/organizations'));

const page = (element: React.ReactNode) => (
  <Suspense fallback={<DashboardSkeleton />}>{element}</Suspense>
);

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <BrowserRouter
            basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}
          >
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route element={<ProtectedShell role="donor" />}>
                <Route path="/donor" element={page(<DonorDashboard />)} />
              </Route>
              <Route element={<ProtectedShell role="charity" />}>
                <Route path="/charity" element={page(<CharityDashboard />)} />
              </Route>
              <Route element={<ProtectedShell role="admin" />}>
                <Route path="/admin" element={page(<AdminDashboard />)} />
                <Route
                  path="/admin/organizations"
                  element={page(<Organizations />)}
                />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
          <Toaster
            dir="rtl"
            position="bottom-left"
            toastOptions={{
              style: { fontFamily: 'var(--app-font-sans)' },
            }}
          />
        </AuthProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}

export default App;
