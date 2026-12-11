import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { Layout } from './components/Layout.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.tsx';
import { StudentsPage } from './pages/admin/StudentsPage.tsx';
import { RoomsPage } from './pages/admin/RoomsPage.tsx';
import { AllocationsPage } from './pages/admin/AllocationsPage.tsx';
import { FeesPage } from './pages/admin/FeesPage.tsx';
import { ComplaintsPage } from './pages/admin/ComplaintsPage.tsx';
import { VisitorsPage } from './pages/admin/VisitorsPage.tsx';
import { AttendancePage } from './pages/admin/AttendancePage.tsx';
import { NoticesPage } from './pages/admin/NoticesPage.tsx';
import { ReportsPage } from './pages/admin/ReportsPage.tsx';
import { MessMenuPage } from './pages/admin/MessMenuPage.tsx';
import { LostItemsPage } from './pages/admin/LostItemsPage.tsx';
import { FoodDeliveriesPage } from './pages/admin/FoodDeliveriesPage.tsx';
import { StudentPortalPage } from './pages/student/StudentPortalPage.tsx';

const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile } = useAuth();
  if (profile?.role !== 'ADMIN') {
    return <Navigate to="/student-portal" replace />;
  }
  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
        <p className="text-sm text-slate-600">Loading GMU Stay · GM University Hostel Portal...</p>
      </div>
    );
  }

  if (!profile) {
    return <LoginPage />;
  }

  const isAdmin = profile.role === 'ADMIN';

  return (
    <Layout>
      <Routes>
        <Route
          path="/"
          element={
            isAdmin ? (
              <AdminDashboardPage />
            ) : (
              <Navigate to="/student-portal" replace />
            )
          }
        />
        <Route
          path="/students"
          element={
            <AdminRoute>
              <StudentsPage />
            </AdminRoute>
          }
        />
        <Route
          path="/rooms"
          element={
            <AdminRoute>
              <RoomsPage />
            </AdminRoute>
          }
        />
        <Route
          path="/allocations"
          element={
            <AdminRoute>
              <AllocationsPage />
            </AdminRoute>
          }
        />
        <Route
          path="/fees"
          element={
            <AdminRoute>
              <FeesPage />
            </AdminRoute>
          }
        />
        <Route
          path="/complaints"
          element={
            <AdminRoute>
              <ComplaintsPage />
            </AdminRoute>
          }
        />
        <Route
          path="/visitors"
          element={
            <AdminRoute>
              <VisitorsPage />
            </AdminRoute>
          }
        />
        <Route
          path="/attendance"
          element={
            <AdminRoute>
              <AttendancePage />
            </AdminRoute>
          }
        />
        <Route
          path="/notices"
          element={
            <AdminRoute>
              <NoticesPage />
            </AdminRoute>
          }
        />
        <Route
          path="/mess-menu"
          element={
            <AdminRoute>
              <MessMenuPage />
            </AdminRoute>
          }
        />
        <Route
          path="/lost-items"
          element={
            <AdminRoute>
              <LostItemsPage />
            </AdminRoute>
          }
        />
        <Route
          path="/food-deliveries"
          element={
            <AdminRoute>
              <FoodDeliveriesPage />
            </AdminRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <AdminRoute>
              <ReportsPage />
            </AdminRoute>
          }
        />
        <Route path="/student-portal" element={<StudentPortalPage />} />
        <Route
          path="*"
          element={<Navigate to={isAdmin ? '/' : '/student-portal'} replace />}
        />
      </Routes>
    </Layout>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
