import type { ComponentType } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ConfirmProvider } from './components/ui';
import ProtectedRoute from './routes/ProtectedRoute';
import RoleRoute from './routes/RoleRoute';
import MainLayout from './layouts/MainLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import DepartmentsPage from './pages/DepartmentsPage';
import EmployeesPage from './pages/EmployeesPage';
import EmployeeProfilePage from './pages/EmployeeProfilePage';
import ContractsPage from './pages/ContractsPage';
import LeavesPage from './pages/LeavesPage';
import AttendancesPage from './pages/AttendancesPage';
import PayrollPage from './pages/PayrollPage';
import RecruitmentPage from './pages/RecruitmentPage';
import TrainingsPage from './pages/TrainingsPage';
import EvaluationsPage from './pages/EvaluationsPage';
import UsersPage from './pages/UsersPage';

const appRoutes: { path: string; Page: ComponentType }[] = [
  { path: '/', Page: DashboardPage },
  { path: '/departments', Page: DepartmentsPage },
  { path: '/employees', Page: EmployeesPage },
  { path: '/employees/:id', Page: EmployeeProfilePage },
  { path: '/contracts', Page: ContractsPage },
  { path: '/leaves', Page: LeavesPage },
  { path: '/attendances', Page: AttendancesPage },
  { path: '/payroll', Page: PayrollPage },
  { path: '/recruitment', Page: RecruitmentPage },
  { path: '/trainings', Page: TrainingsPage },
  { path: '/evaluations', Page: EvaluationsPage },
  { path: '/users', Page: UsersPage },
];

export default function App() {
  return (
    <AuthProvider>
      <ConfirmProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<MainLayout />}>
              {appRoutes.map(({ path, Page }) => (
                <Route key={path} element={<RoleRoute path={path} />}>
                  <Route path={path} element={<Page />} />
                </Route>
              ))}
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      </ConfirmProvider>
    </AuthProvider>
  );
}
