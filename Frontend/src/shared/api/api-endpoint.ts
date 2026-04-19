export const API_ENDPOINTS = {
  // ========== AUTH ENDPOINTS ==========
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    LOGOUT: '/auth/logout',
    REFRESH_TOKEN: '/auth/refresh',
    FORGOT_PASSWORD: '/auth/forgot-password',
    RESET_PASSWORD: '/auth/reset-password',
    VERIFY_EMAIL: '/auth/verify-email',
    ME: '/auth/me',
  },

  // ========== USER ENDPOINTS ==========
  USERS: {
    BASE: '/users',
    BY_ID: (id: string) => `/users/${id}`,
    PROFILE: '/users/profile',
    UPDATE_PROFILE: '/users/profile',
    CHANGE_PASSWORD: '/users/change-password',
    UPLOAD_AVATAR: '/users/avatar',
  },

  // ========== WORKSPACE ENDPOINTS ==========
  WORKSPACES: {
    BASE: '/workspaces',
    BY_ID: (id: string) => `/workspaces/${id}`,
    ARCHIVED: '/workspaces/archived',
    MEMBERS: (id: string) => `/workspaces/${id}/members`,
    ADD_MEMBER: (id: string) => `/workspaces/${id}/members`,
    INVITE_MEMBER: (id: string) => `/workspaces/${id}/invite`,
    REMOVE_MEMBER: (id: string, memberId: string) => 
      `/workspaces/${id}/members/${memberId}`,
    ARCHIVE: (id: string) => `/workspaces/${id}/archive`,
    REOPEN: (id: string) => `/workspaces/${id}/reopen`,
    UPDATE_ROLE: (id: string, memberId: string) => 
      `/workspaces/${id}/members/${memberId}`,
  },

  // ========== BOARD ENDPOINTS ==========
  BOARDS: {
    BASE: '/boards',
    BY_ID: (id: string) => `/boards/${id}`,
    BY_WORKSPACE: '/boards',
    LISTS: (boardId: string) => `/boards/${boardId}/lists`,
    MEMBERS: (boardId: string) => `/boards/${boardId}/members`,
    REMOVE_MEMBER: (boardId: string, userId: string) =>
      `/boards/${boardId}/members/${userId}`,
    INVITE: (boardId: string) => `/boards/${boardId}/invite`,
    JOIN_BY_INVITE: (boardId: string, inviteToken: string) =>
      `/boards/${boardId}/invite/${inviteToken}`,
    GENERATE_INVITE_LINK: (boardId: string) =>
      `/boards/${boardId}/generate-link`,
    DELETE_INVITE_LINK: (boardId: string) => `/boards/${boardId}/invite-link`,
    TRANSFER_OWNERSHIP: (boardId: string) =>
      `/boards/${boardId}/transfer-ownership`,
    SETTINGS: (boardId: string) => `/boards/${boardId}/settings`,
    UPDATE_COVER: (boardId: string) => `/boards/${boardId}/settings/cover`,
    ACTIVITY: (boardId: string) => `/boards/${boardId}/activity`,
    SEARCH_CARDS: (boardId: string) => `/boards/${boardId}/cards/search`,
    LABELS: (boardId: string) => `/boards/${boardId}/labels`,
  },

  // ========== LIST ENDPOINTS ==========
  LISTS: {
    BASE: '/lists',
    BY_ID: (id: string) => `/lists/${id}`,
    CARDS: (listId: string) => `/lists/${listId}/cards`,
    REORDER: (listId: string) => `/lists/${listId}/reorder`,
  },

  // ========== CARD ENDPOINTS ==========
  CARDS: {
    BASE: '/cards',
    BY_ID: (id: string) => `/cards/${id}`,
    COMMENTS: (cardId: string) => `/cards/${cardId}/comments`,
    ATTACHMENTS: (cardId: string) => `/cards/${cardId}/attachments`,
    ATTACHMENT: (cardId: string, attachmentId: string) =>
      `/cards/${cardId}/attachments/${attachmentId}`,
    ACTIONS: (cardId: string) => `/cards/${cardId}/actions`,
    ACTIONS_COMMENTS: (cardId: string) => `/cards/${cardId}/actions/comments`,
    ACTION_COMMENT: (cardId: string, actionId: string) =>
      `/cards/${cardId}/actions/${actionId}/comments`,
    CHECKLISTS: (cardId: string) => `/cards/${cardId}/checklists`,
    CHECKLIST: (cardId: string, checklistId: string) =>
      `/cards/${cardId}/checklists/${checklistId}`,
    CHECK_ITEMS: (cardId: string, checklistId: string) =>
      `/cards/${cardId}/checklists/${checklistId}/checkItems`,
    CHECK_ITEM: (cardId: string, checklistId: string, checkItemId: string) =>
      `/cards/${cardId}/checklists/${checklistId}/checkItems/${checkItemId}`,
    MEMBERS: (cardId: string) => `/cards/${cardId}/members`,
    MEMBER: (cardId: string, memberId: string) =>
      `/cards/${cardId}/members/${memberId}`,
    LABEL: (cardId: string, labelId: string) => `/cards/${cardId}/labels/${labelId}`,
  },

  ROLES: {
    BASE: '/roles',
    BY_GROUP: (group: string) => `/roles/group/${group}`,
  },

  LABELS: {
    BY_ID: (id: string) => `/labels/${id}`,
  },

  // ========== COMMENT ENDPOINTS ==========
  COMMENTS: {
    BASE: '/comments',
    BY_ID: (id: string) => `/comments/${id}`,
  },

  // ========== NOTIFICATION ENDPOINTS ==========
  NOTIFICATIONS: {
    BASE: '/notifications',
    STREAM: '/notifications/stream',
    BY_ID: (id: string) => `/notifications/${id}`,
    MARK_READ: (id: string) => `/notifications/${id}`,
  },
} as const;

export type ApiEndpoints = typeof API_ENDPOINTS;
