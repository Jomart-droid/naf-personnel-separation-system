import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import ProcessingOverlay from './components/ProcessingOverlay';
import PageLoader from './components/PageLoader';
import { PrivateRoute, StaffRoute } from './routes/RouteGuards';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const CreateUserPage = lazy(() => import('./pages/CreateUserPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ApplicationForm = lazy(() => import('./pages/ApplicationForm'));
const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage'));
const StaffDashboardPage = lazy(() => import('./pages/StaffDashboardPage'));
const StaffPasswordChangePage = lazy(() => import('./pages/StaffPasswordChangePage'));
const PmgApplicationReviewPage = lazy(() => import('./pages/PmgApplicationReviewPage'));
const PagCaseReviewPage = lazy(() => import('./pages/PagCaseReviewPage'));

export default function App() {
  return (
    <BrowserRouter>
      <ProcessingOverlay />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/create-user" element={<CreateUserPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<PrivateRoute><DashboardPage /></PrivateRoute>} />
          <Route path="/apply" element={<PrivateRoute><ApplicationForm /></PrivateRoute>} />
          <Route path="/admin" element={<AdminLoginPage />} />
          <Route path="/admin/change-password" element={<StaffRoute><StaffPasswordChangePage /></StaffRoute>} />
          <Route path="/admin/dashboard" element={<StaffRoute><StaffDashboardPage /></StaffRoute>} />
          <Route path="/admin/pag" element={<StaffRoute><StaffDashboardPage /></StaffRoute>} />
          <Route path="/admin/pag/:queue" element={<StaffRoute><StaffDashboardPage /></StaffRoute>} />
          <Route path="/admin/pmg/review/:id" element={<StaffRoute><PmgApplicationReviewPage /></StaffRoute>} />
          <Route path="/admin/pag/review/:id" element={<StaffRoute><PagCaseReviewPage /></StaffRoute>} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
