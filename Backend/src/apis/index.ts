import { Router } from 'express';

import authenticateJWT from '../common/middleware/authentication';
import AuthRouter from './auth/auth.route';
import BoardRouter from './boards/board.route';
import RoleRouter from './roles/role.route';
import UserRouter from './users/user.route';
import WorkspaceRouter from './workspaces/workspace.route';
import ListRouter from './lists/list.route';
import CardRouter from './cards/card.route';
import NotificationRouter from './notification/notification.route';
import commentRoute from '@/apis/comments/comment.route';
import LabelRouter from './labels/label.route';

const route = Router();
route.use('/users', UserRouter);
route.use('/auth', AuthRouter);
route.use('/workspaces', authenticateJWT, WorkspaceRouter);
route.use('/boards', authenticateJWT, BoardRouter);
route.use('/roles', authenticateJWT, RoleRouter);
route.use('/lists', authenticateJWT, ListRouter);
route.use('/cards', authenticateJWT, CardRouter);
route.use('/notifications', authenticateJWT, NotificationRouter);
route.use('/comments', authenticateJWT, commentRoute);
route.use('/labels', authenticateJWT, LabelRouter);
export default route;
