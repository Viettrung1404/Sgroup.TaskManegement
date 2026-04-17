export interface User {
  id: string;
  email: string;
  name: string | null;
  bio: string | null;
  avatarUrl: string | null;
//   isActive: boolean;
//   googleId: string | null;
//   createdAt: string; // ISO date string
//   updatedAt: string; // ISO date string
}

export interface Role {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  id: string;
  userId: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  role: Role;
  joinedAt: string;
}

export interface Board {
  id: string;
  title: string;
  description: string | null;
  coverUrl?: string | null;
  visibility: 'private' | 'public' | 'workspace';
  createdAt: string;
  updatedAt: string;
}

export interface BoardDetail extends Board {
  isClosed?: boolean;
  memberManagePolicy?: 'admins_only' | 'all_members';
  commentPolicy?: 'disabled' | 'members' | 'workspace' | 'anyone';
  workspaceMembersCanEditAndJoin?: boolean;
  workspace?: {
    id: string;
    title: string;
  };
}

export interface ListCard {
  id: string;
  title: string;
  description: string | null;
  position: number;
  boardId: string;
  listId: string;
  start?: string | null;
  due?: string | null;
  labels?: BoardLabel[];
  members?: CardMember[];
  isArchived?: boolean;
  isCompleted?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface BoardLabel {
  id: string;
  name: string;
  color: string;
}

export interface BoardMember {
  id: string;
  name: string;
  email: string;
  roleName: string;
}

export interface BoardRole {
  id: string;
  name: string;
  description?: string;
  hierarchy?: number;
}

export interface CardMember {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
}

export interface CardDetail extends ListCard {
  start?: string | null;
  due?: string | null;
  labels?: BoardLabel[];
  members?: CardMember[];
}

export interface CardComment {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  author?: {
    id: string;
    name?: string | null;
    email?: string | null;
  } | null;
}

export interface CardAction {
  id: string;
  type?: string;
  data?: {
    text?: string;
    [key: string]: unknown;
  };
  date?: string;
  memberCreator?: {
    id: string;
    name?: string | null;
    email?: string | null;
  };
}

export interface CardAttachment {
  id: string;
  name: string;
  url: string;
  mimeType?: string | null;
  bytes?: number | null;
  createdAt?: string;
  userId?: string;
}

export interface CardCheckItem {
  id: string;
  name: string;
  position: number;
  isChecked: boolean;
  due?: string | null;
  dueReminder?: string | null;
}

export interface CardChecklist {
  id: string;
  name: string;
  position: number;
  checkItems?: CardCheckItem[];
}

export interface BoardActivityItem {
  id: string;
  boardId: string;
  actionType: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  actor?: {
    id: string;
    name?: string | null;
    email?: string | null;
  } | null;
}

export interface BoardActivityResponse {
  items: BoardActivityItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CardSearchFilters {
  keyword?: string;
  labelIds?: string[];
  memberId?: string;
  dueFrom?: string;
  dueTo?: string;
}

export interface RealtimeNotification {
  type: string;
  notification?: {
    id: string;
    type: string;
    isRead: boolean;
    data?: Record<string, unknown>;
    createdAt: string;
    actionId?: string;
  };
}

export interface BoardList {
  id: string;
  title: string;
  position: number;
  boardId?: string;
  isArchived?: boolean;
  cards: ListCard[];
}

export interface Workspace {
  id: string;
  title: string;
  description: string | null;
  visibility: 'private' | 'public';
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  myRole: Role;
  boards: Board[];
  members: WorkspaceMember[];
}

// DTO for login/register responses
export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

// DTO for login request
export interface LoginRequest {
  email: string;
  password: string;
}

// DTO for register request
export interface RegisterRequest {
  email: string;
  password: string;
  name?: string;
}

// DTO for update user profile
export interface UpdateUserRequest {
  name?: string;
  bio?: string;
  avatarUrl?: string;
}