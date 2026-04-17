export const ROUTES = {
  HOME: "/",
  LOGIN: "/login",
  RESULT: "/result",
  BOARD: {
    DETAIL: "/board/:boardId",
    detail: (boardId: string) => `/board/${boardId}`,
  },
  // Dashboard routes - nested under /dashboard
  DASHBOARD: {
    ROOT: "/dashboard",
    WORKSPACES: "/dashboard/workspaces",
    WORKSPACE_DETAIL: "/dashboard/workspaces/:workspaceId",
  },
};