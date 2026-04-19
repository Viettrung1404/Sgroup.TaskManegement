import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { boardService } from '@/entities/board';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { ROUTES } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/ui/card';

const parseApiError = (err: unknown, fallback: string) => {
  const apiMessage =
    (err as { response?: { data?: { message?: string } } })?.response?.data
      ?.message;

  if (apiMessage) {
    return apiMessage;
  }

  return err instanceof Error ? err.message : fallback;
};

const isAlreadyBoardMemberMessage = (message: string) => {
  return /already\s+a\s+member/i.test(message);
};

export const BoardInvitePage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { boardId, inviteToken } = useParams<{
    boardId: string;
    inviteToken: string;
  }>();

  const { isAuthenticated, isLoading: isAuthLoading } = useAuthStore();

  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [hasAttemptedJoin, setHasAttemptedJoin] = useState(false);

  const loginRedirectPath = useMemo(() => {
    return `${location.pathname}${location.search}`;
  }, [location.pathname, location.search]);

  const handleGoToLogin = () => {
    navigate(
      `${ROUTES.LOGIN}?redirect=${encodeURIComponent(loginRedirectPath)}`,
      { replace: true }
    );
  };

  useEffect(() => {
    if (!boardId || !inviteToken) {
      setJoinError('Invalid invite link.');
      return;
    }

    if (isAuthenticated !== true || hasAttemptedJoin) {
      return;
    }

    const joinBoard = async () => {
      setIsJoining(true);
      setJoinError(null);
      setHasAttemptedJoin(true);

      try {
        const response = await boardService.joinByInviteLink(boardId, inviteToken);

        if (!response.success) {
          const message = response.message || 'Failed to join board from invite link.';
          if (isAlreadyBoardMemberMessage(message)) {
            navigate(ROUTES.BOARD.detail(boardId), { replace: true });
            return;
          }

          setJoinError(message);
          return;
        }

        navigate(ROUTES.BOARD.detail(boardId), { replace: true });
      } catch (err) {
        const message = parseApiError(err, 'Failed to join board from invite link.');
        if (isAlreadyBoardMemberMessage(message)) {
          navigate(ROUTES.BOARD.detail(boardId), { replace: true });
          return;
        }

        setJoinError(message);
      } finally {
        setIsJoining(false);
      }
    };

    void joinBoard();
  }, [boardId, inviteToken, isAuthenticated, hasAttemptedJoin, navigate]);

  if (!boardId || !inviteToken) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Invite Link Is Invalid</CardTitle>
            <CardDescription>
              The invite URL is missing required information.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => navigate(ROUTES.DASHBOARD.ROOT)}>
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isAuthLoading || isAuthenticated === null) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4 text-sm text-slate-600">
        Checking your session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Sign In Required</CardTitle>
            <CardDescription>
              You need to sign in before joining this board invitation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button className="w-full" onClick={handleGoToLogin}>
              Sign In to Join Board
            </Button>
            <Button
              className="w-full"
              variant="outline"
              onClick={() => navigate(ROUTES.DASHBOARD.ROOT)}
            >
              Back to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{isJoining ? 'Joining Board...' : 'Board Invitation'}</CardTitle>
          <CardDescription>
            {isJoining
              ? 'Please wait while we add you to the board.'
              : 'Your invite link is being processed.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {joinError ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
              {joinError}
            </div>
          ) : null}

          {!isJoining && joinError ? (
            <div className="flex gap-2">
              <Button onClick={() => navigate(ROUTES.BOARD.detail(boardId))}>
                Open Board
              </Button>
              <Button variant="outline" onClick={() => navigate(ROUTES.DASHBOARD.ROOT)}>
                Dashboard
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
};
