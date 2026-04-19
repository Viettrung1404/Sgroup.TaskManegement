import { AuthService } from './auth.service';
import { Request, Response } from 'express';
import { redisClient } from '@/config/redisClient';
import crypto from 'crypto';
const authService = new AuthService();

import {
  ServiceResponse,
  ResponseStatus,
} from '@/common/models/serviceResponse';
import { StatusCodes } from 'http-status-codes';
import { verifyJwt } from '@/common/utils/jwtUtils';

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  return 'Unknown error';
};

const resolveGoogleRedirectUri = (): string => {
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (redirectUri) {
    return redirectUri;
  }

  const backendUrl = process.env.BACKEND_URL?.trim();
  if (backendUrl) {
    return `${backendUrl.replace(/\/$/, '')}/auth/google/callback`;
  }

  throw new Error('GOOGLE_REDIRECT_URI is not configured');
};

export class AuthController {
  static async register(req: Request): Promise<ServiceResponse<any>> {
    const data = req.body;
    if (!data.name || !data.email || !data.password) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        'All fields are required',
        null,
        StatusCodes.BAD_REQUEST
      );
    }

    const checkedVerifyEmail = await redisClient.get(`verified:${data.email}`);
    if (!checkedVerifyEmail) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        'Email has not been verified yet',
        null,
        StatusCodes.BAD_REQUEST
      );
    }

    if (data.password.length < 6) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        'Password must be at least 6 characters',
        null,
        StatusCodes.BAD_REQUEST
      );
    }

    try {
      const result = await authService.register(data);
      await Promise.all([
        redisClient.del(`verified:${data.email}`),
        redisClient.del(`email:${data.email}`),
      ]);
      return new ServiceResponse(
        ResponseStatus.Success,
        'Register successfully',
        result,
        StatusCodes.CREATED
      );
    } catch (error: any) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        error.message,
        null,
        StatusCodes.BAD_REQUEST
      );
    }
  }

  static async login(
    req: Request,
    res: Response
  ): Promise<ServiceResponse<any>> {
    const data = req.body;
    if (!data.email || !data.password) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        'All fields are required',
        null,
        StatusCodes.BAD_REQUEST
      );
    }
    try {
      const userAgent = req.headers['user-agent'];
      const ip = req.ip || req.socket.remoteAddress;

      const result = await authService.login(data, userAgent, ip);

      res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      return new ServiceResponse(
        ResponseStatus.Success,
        'Login successful',
        { accessToken: result.accessToken },
        StatusCodes.OK
      );
    } catch (error: any) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        error.message,
        null,
        StatusCodes.BAD_REQUEST
      );
    }
  }

  static oauthRedirect(req: Request, res: Response) {
    try {
      const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
      if (!clientId) {
        return res
          .status(StatusCodes.INTERNAL_SERVER_ERROR)
          .json({ message: 'GOOGLE_CLIENT_ID is not configured' });
      }

      const state = crypto.randomBytes(16).toString('hex');
      const query = new URLSearchParams({
        client_id: clientId,
        redirect_uri: resolveGoogleRedirectUri(),
        response_type: 'code',
        scope: 'email profile',
        state,
      });

      return res.redirect(
        `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`
      );
    } catch (error) {
      return res
        .status(StatusCodes.INTERNAL_SERVER_ERROR)
        .json({ message: getErrorMessage(error) });
    }
  }

  static async oauthCallback(req: Request, res: Response) {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

    if (!code) {
      return res.redirect(
        `${frontendUrl}/login?error=${encodeURIComponent('Missing OAuth code')}`
      );
    }

    try {
      const userAgent = req.headers['user-agent'];
      const ip = req.ip || req.socket.remoteAddress;

      const result = await authService.loginOAuth2(code, userAgent, ip);

      res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      return res.redirect(
        `${frontendUrl}/oauth2/callback?token=${result.accessToken}`
      );
    } catch (error) {
      return res.redirect(
        `${frontendUrl}/login?error=${encodeURIComponent(getErrorMessage(error))}`
      );
    }
  }

  static async refreshToken(req: Request): Promise<ServiceResponse<any>> {
    try {
      const refreshToken = req.cookies.refreshToken;

      if (!refreshToken) {
        return new ServiceResponse(
          ResponseStatus.Failed,
          'No refresh token provided',
          null,
          StatusCodes.UNAUTHORIZED
        );
      }

      const token = await authService.refreshToken(refreshToken);
      return new ServiceResponse(
        ResponseStatus.Success,
        'Token refreshed successfully',
        { accessToken: token.accessToken },
        StatusCodes.OK
      );
    } catch (error) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        getErrorMessage(error),
        null,
        StatusCodes.UNAUTHORIZED
      );
    }
  }

  static async forgetPassword(req: Request): Promise<ServiceResponse<any>> {
    const { email } = req.body;
    const lastSentRequestForgotPassword = await redisClient.get(
      `lastSentRequestForgotPassword:${email}`
    );
    if (lastSentRequestForgotPassword) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        'Too many requests. Please wait a few minutes before requesting again.',
        null,
        StatusCodes.TOO_MANY_REQUESTS
      );
    }
    try {
      await authService.forgetPassword(email);
      await redisClient.set(
        `lastSentRequestForgotPassword:${email}`,
        Date.now().toString(),
        { EX: 60 }
      );
      return new ServiceResponse(
        ResponseStatus.Success,
        'Reset code sent to your email',
        null,
        StatusCodes.OK
      );
    } catch (error) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        getErrorMessage(error),
        null,
        StatusCodes.BAD_REQUEST
      );
    }
  }

  static async resetPassword(req: Request): Promise<ServiceResponse<any>> {
    const { email, code, newPassword } = req.body;
    try {
      await authService.resetPassword(email, newPassword, code);
      return new ServiceResponse(
        ResponseStatus.Success,
        'Password has been reset successfully',
        null,
        StatusCodes.OK
      );
    } catch (error) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        getErrorMessage(error),
        null,
        StatusCodes.BAD_REQUEST
      );
    }
  }

  static async getMe(req: Request): Promise<ServiceResponse<any>> {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader) {
        return new ServiceResponse(
          ResponseStatus.Failed,
          'No token provided',
          null,
          StatusCodes.UNAUTHORIZED
        );
      }

      const token = authHeader.split(' ')[1];
      const decoded = verifyJwt(token) as { userId?: string };

      if (!decoded?.userId) {
        return new ServiceResponse(
          ResponseStatus.Failed,
          'Invalid token payload',
          null,
          StatusCodes.UNAUTHORIZED
        );
      }

      const user = await authService.getMe(decoded.userId);
      return new ServiceResponse(
        ResponseStatus.Success,
        'User retrieved successfully',
        user,
        StatusCodes.OK
      );
    } catch {
      return new ServiceResponse(
        ResponseStatus.Failed,
        'Invalid or expired token',
        null,
        StatusCodes.UNAUTHORIZED
      );
    }
  }

  static async logout(
    req: Request,
    res: Response
  ): Promise<ServiceResponse<any>> {
    try {
      const refreshToken = req.cookies.refreshToken;

      if (!refreshToken) {
        return new ServiceResponse(
          ResponseStatus.Failed,
          'No refresh token provided',
          null,
          StatusCodes.BAD_REQUEST
        );
      }

      const result = await authService.logout(refreshToken);

      res.clearCookie('refreshToken');

      return new ServiceResponse(
        ResponseStatus.Success,
        result.message,
        null,
        StatusCodes.OK
      );
    } catch (error: any) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        error.message,
        null,
        StatusCodes.BAD_REQUEST
      );
    }
  }
}
