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
const DonationNew = lazy(() => import('@/pages/donation-new'));
const DonorBatch = lazy(() => import('@/pages/donor-batch'));
const CharityBatch = lazy(() => import('@/pages/charity-batch'));
const CharityClaim = lazy(() => import('@/pages/charity-claim'));
const Partner = lazy(() => import('@/pages/partner'));
const Sponsors = lazy(() => import('@/pages/sponsors'));
const Vehicles = lazy(() => import('@/pages/vehicles'));
const AdminBatches = lazy(() => import('@/pages/admin-batches'));
const AdminBatch = lazy(() => import('@/pages/admin-batch'));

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
                <Route path="/donor/partner" element={page(<Partner />)} />
                <Route path="/donor/new" element={page(<DonationNew />)} />
                <Route
                  path="/donor/batches/:id"
                  element={page(<DonorBatch />)}
                />
              </Route>
              <Route element={<ProtectedShell role="charity" />}>
                <Route path="/charity" element={page(<CharityDashboard />)} />
                <Route
                  path="/charity/batches/:id"
                  element={page(<CharityBatch />)}
                />
                <Route
                  path="/charity/claims/:id"
                  element={page(<CharityClaim />)}
                />
                <Route
                  path="/charity/vehicles"
                  element={page(<Vehicles />)}
                />
              </Route>
              <Route element={<ProtectedShell role="admin" />}>
                <Route path="/admin/sponsors" element={page(<Sponsors />)} />
                <Route path="/admin" element={page(<AdminDashboard />)} />
                <Route
                  path="/admin/batches"
                  element={page(<AdminBatches />)}
                />
                <Route
                  path="/admin/batches/:id"
                  element={page(<AdminBatch />)}
                />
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
