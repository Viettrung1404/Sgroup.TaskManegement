export const ROUTES = {
  HOME: "/",
  LOGIN: "/login",
  RESULT: "/result",
  BOARD: {
    DETAIL: "/board/:boardId",
    INVITE: "/board/invite/:boardId/:inviteToken",
    detail: (boardId: string) => `/board/${boardId}`,
    invite: (boardId: string, inviteToken: string) =>
      `/board/invite/${boardId}/${inviteToken}`,
  },
  // Dashboard routes - nested under /dashboard
  DASHBOARD: {
    ROOT: "/dashboard",
    WORKSPACES: "/dashboard/workspaces",
    WORKSPACE_DETAIL: "/dashboard/workspaces/:workspaceId",
  },
};