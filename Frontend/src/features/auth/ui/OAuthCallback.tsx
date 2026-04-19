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
    const oauthError =
      searchParams.get('error') || searchParams.get('error_description');
    if (oauthError) {
      navigate(`${ROUTES.LOGIN}?error=${encodeURIComponent(oauthError)}`, {
        replace: true,
      });
      return;
    }

    const token = searchParams.get('token');

    if (token) {
      setTokenAndUser(token)
        .then(() => navigate(ROUTES.DASHBOARD.ROOT, { replace: true }))
        .catch((error: any) => {
          const message =
            error?.response?.data?.message ||
            error?.message ||
            'OAuth login failed';
          navigate(`${ROUTES.LOGIN}?error=${encodeURIComponent(message)}`, {
            replace: true,
          });
        });
    } else {
      navigate(
        `${ROUTES.LOGIN}?error=${encodeURIComponent('Missing OAuth token')}`,
        {
          replace: true,
        }
      );
    }
  }, [searchParams, navigate, setTokenAndUser]);

  return <PageLoader />;
};
