import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { PageLoader } from '@/shared/components/Loader';
import { ROUTES } from '@/shared/config';

export const GuestGuard = () => {
  const { isAuthenticated, isLoading } = useAuthStore();

  if (isLoading) {
    return <PageLoader />;
  }

  // If authenticated, redirect to dashboard
  if (isAuthenticated) {
    return <Navigate to={ROUTES.DASHBOARD.ROOT} replace />;
  }

  return <Outlet />;
};
