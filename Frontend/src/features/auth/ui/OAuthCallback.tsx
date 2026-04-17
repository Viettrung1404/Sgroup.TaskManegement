import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../model/useAuthStore';
import { PageLoader } from '@/shared/components/Loader';
import { ROUTES } from '@/shared/config';

export const OAuthCallback = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setTokenAndUser } = useAuthStore();

  useEffect(() => {
    const token = searchParams.get('token');
    
    if (token) {
      setTokenAndUser(token)
        .then(() => navigate(ROUTES.DASHBOARD.ROOT, { replace: true }))
        .catch(() => navigate(ROUTES.LOGIN, { replace: true }));
    } else {
      navigate(ROUTES.LOGIN, { replace: true });
    }
  }, [searchParams, navigate, setTokenAndUser]);

  return <PageLoader />;
};
