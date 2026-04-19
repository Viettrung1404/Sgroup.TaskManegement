import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, Navigate } from "react-router-dom";
import { ROUTES } from "@/shared/config";
import { PageLoader } from "@/shared/components/Loader";
import { DashboardLayout } from "@/app/layout";
import { AuthGuard } from "./guards/AuthGuard";
import { GuestGuard } from "./guards/GuestGuard";
import { useAuthStore } from "@/features/auth/model/useAuthStore";

// Lazy load pages
const LoginPage = lazy(() => 
  import("@/pages/LoginPage/LoginPage").then(module => ({ default: module.LoginPage }))
);
const RegisterPage = lazy(() => 
  import("@/pages/RegisterPage/RegisterPage").then(module => ({ default: module.RegisterPage }))
);
const DashboardPage = lazy(() => 
  import("@/pages/DashboardPage/DashboardPage")
);
const BoardDetailPage = lazy(() =>
  import("@/pages/BoardDetailPage/BoardDetailPage")
);
const BoardInvitePage = lazy(() =>
  import("@/pages/BoardInvitePage/BoardInvitePage").then(module => ({ default: module.BoardInvitePage }))
);
const OAuthCallback = lazy(() => 
  import("@/features/auth/ui/OAuthCallback").then(module => ({ default: module.OAuthCallback }))
);

export const AppRouter = () => {
  const { hydrate } = useAuthStore();

  useEffect(() => {
    hydrate(); // Check token on app startup
  }, [hydrate]);

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Root Redirect */}
        <Route path="/" element={<Navigate to={ROUTES.DASHBOARD.ROOT} replace />} />

        {/* Invite link route (handles auth state internally) */}
        <Route path={ROUTES.BOARD.INVITE} element={<BoardInvitePage />} />

        {/* Public/Guest Only Routes */}
        <Route element={<GuestGuard />}>
          <Route path={ROUTES.LOGIN} element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/oauth2/callback" element={<OAuthCallback />} />
        </Route>

        {/* Protected Dashboard Routes */}
        <Route element={<AuthGuard />}>
          <Route path={ROUTES.BOARD.DETAIL} element={<BoardDetailPage />} />
          <Route path={ROUTES.DASHBOARD.ROOT} element={<DashboardLayout />}>
            <Route index element={<DashboardPage />} />
            {/* Thêm các routes khác dùng chung layout */}
            {/* <Route path="workspaces" element={<WorkspacesPage />} /> */}
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
};