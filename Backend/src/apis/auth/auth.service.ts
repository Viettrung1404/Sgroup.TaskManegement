import { AppDataSource } from '../../config/data-source';
import { User } from '../../common/entities/user.entity';
import { RefreshToken } from '../../common/entities/refresh-token.entity';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { generateJwt } from '../../common/utils/jwtUtils';
import axios from 'axios';
import { EmailService } from '../mail/mail.service';
import { redisClient } from '@/config/redisClient';
import { LoginInput, RegisterInput } from './auth.schema';
import { UserService } from '../users/user.service';

const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'default-refresh';

export class AuthService {
  private userRepository = AppDataSource.getRepository(User);
  private refreshTokenRepository = AppDataSource.getRepository(RefreshToken);
  private emailService = new EmailService();
  private userService = new UserService();

  private async safeGetCache(key: string): Promise<string | null> {
    try {
      return await redisClient.get(key);
    } catch (error) {
      console.warn(`Redis get skipped for key ${key}:`, error);
      return null;
    }
  }

  private async safeSetCache(
    key: string,
    value: string,
    ttlSeconds: number
  ): Promise<void> {
    try {
      await redisClient.set(key, value, { EX: ttlSeconds });
    } catch (error) {
      console.warn(`Redis set skipped for key ${key}:`, error);
    }
  }

  private resolveGoogleRedirectUri(): string {
    const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();
    if (redirectUri) {
      return redirectUri;
    }

    const backendUrl = process.env.BACKEND_URL?.trim();
    if (backendUrl) {
      return `${backendUrl.replace(/\/$/, '')}/auth/google/callback`;
    }

    throw new Error('GOOGLE_REDIRECT_URI is not configured');
  }

  async register(data: RegisterInput) {
    const existingEmail = await this.userRepository.findOne({
      where: { email: data.email },
    });

    if (existingEmail) throw new Error('Email already exists');

    const hashedPassword = await bcrypt.hash(data.password, 10);
    const newUser = this.userRepository.create({
      ...data,
      password: hashedPassword,
      isActive: true,
    });
    await this.userRepository.save(newUser);

    return {
      message: 'Register successfully',
      user: { name: newUser.name, email: newUser.email },
    };
  }

  async login(data: LoginInput, userAgent?: string, ip?: string) {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .select(['user.id', 'user.email', 'user.password', 'user.isActive'])
      .where('user.email = :email', { email: data.email })
      .getOne();

    if (!user) throw new Error('User not found');
    if (!user.isActive) throw new Error('Account is not active');

    const isPasswordValid = await bcrypt.compare(data.password, user.password);
    if (!isPasswordValid) throw new Error('Invalid password');

    const userWithoutPassword = {
      id: user.id,
      email: user.email,
      isActive: user.isActive,
    };
    await this.safeSetCache(
      `user:${user.id}`,
      JSON.stringify(userWithoutPassword),
      900
    );
    const accessToken = generateJwt({ userId: user.id, email: user.email });

    const refreshToken = jwt.sign(
      { userId: user.id, email: user.email, jti: this.generateJti() },
      JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    await this.refreshTokenRepository.save(
      this.refreshTokenRepository.create({
        userId: user.id,
        hash: await bcrypt.hash(refreshToken, 10),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        revoked: false,
        userAgent,
        ip,
      })
    );

    return { message: 'Login successful', accessToken, refreshToken };
  }

  async loginOAuth2(code: string, userAgent?: string, ip?: string) {
    if (!code) {
      throw new Error('Missing Google authorization code');
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

    if (!clientId || !clientSecret) {
      throw new Error('Google OAuth credentials are not configured');
    }

    const tokenRequestBody = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: this.resolveGoogleRedirectUri(),
      grant_type: 'authorization_code',
    });

    const tokenResponse = await axios.post(
      'https://oauth2.googleapis.com/token',
      tokenRequestBody.toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );

    const googleAccessToken = tokenResponse.data?.access_token;
    if (!googleAccessToken) {
      throw new Error('Google token exchange failed');
    }

    const profileResponse = await axios.get(
      'https://www.googleapis.com/oauth2/v2/userinfo',
      {
        headers: { Authorization: `Bearer ${googleAccessToken}` },
      }
    );

    const { email, name, id: providerId } = profileResponse.data;
    let user = await this.userRepository.findOne({ where: { email } });

    if (!user) {
      user = await this.userRepository.save({
        email,
        name,
        provider: 'google',
        googleId: providerId,
        isActive: true,
      });
    } else {
      user.provider = 'google';
      user.googleId = providerId;
      if (!user.isActive) {
        user.isActive = true;
      }
      await this.userRepository.save(user);
    }

    const refreshTokenEntity = this.refreshTokenRepository.create({
      userId: user.id,
      hash: 'temporary',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      revoked: false,
      userAgent,
      ip,
    });

    await this.refreshTokenRepository.save(refreshTokenEntity);

    const accessToken = generateJwt({
      userId: user.id,
      email: user.email,
    });

    const refreshTokenPayload = {
      userId: user.id,
      email: user.email,
      jti: refreshTokenEntity.jti,
    };

    const refreshToken = jwt.sign(refreshTokenPayload, JWT_REFRESH_SECRET, {
      expiresIn: '7d',
    });

    const hashedRefreshToken = await bcrypt.hash(refreshToken, 10);
    refreshTokenEntity.hash = hashedRefreshToken;
    await this.refreshTokenRepository.save(refreshTokenEntity);

    return { message: 'Login successful', accessToken, refreshToken };
  }

  async refreshToken(oldRefreshToken: string) {
    try {
      const decoded = jwt.verify(oldRefreshToken, JWT_REFRESH_SECRET) as any;

      const storedToken = await this.refreshTokenRepository.findOne({
        where: { jti: decoded.jti, userId: decoded.userId },
      });

      if (!storedToken || storedToken.revoked) {
        throw new Error('Invalid refresh token');
      }

      if (new Date() > storedToken.expiresAt) {
        throw new Error('Refresh token expired');
      }

      const user = await this.userRepository.findOne({
        where: { id: decoded.userId },
      });

      if (!user) throw new Error('User not found');

      const newAccessToken = generateJwt({
        userId: user.id,
        email: user.email,
      });

      return { accessToken: newAccessToken };
    } catch {
      throw new Error('Refresh Token expired or invalid!');
    }
  }

  async forgetPassword(email: string) {
    const user = await this.userRepository.findOne({
      where: { email, isActive: true },
    });
    if (!user) throw new Error('User not found!');
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const oldForgetPasswordCode = await redisClient.get(
      `forgetPassword:${email}`
    );
    if (oldForgetPasswordCode) {
      await redisClient.del(`forgetPasswordCode:${oldForgetPasswordCode}`);
    }
    await redisClient.set(`forgetPassword:${email}`, code, { EX: 15 * 60 });
    await redisClient.set(`forgetPasswordCode:${code}`, email, { EX: 15 * 60 });
    await this.emailService.sendForgotPasswordEmail(email, code);
    return { message: 'Verification code sent to your email' };
  }

  async resetPassword(email: string, newPassword: string, code: string) {
    const user = await this.userRepository.findOne({ where: { email } });
    if (!user) throw new Error('User not found');
    const savedCode = await redisClient.get(`forgetPassword:${email}`);
    if (!savedCode) throw new Error('Code expired or invalid');
    if (savedCode !== code) throw new Error('Invalid code');
    const newHashedPassword = await bcrypt.hash(newPassword, 10);
    if (await bcrypt.compare(newPassword, user.password)) {
      throw new Error('New password must be different from the old password');
    }
    user.password = newHashedPassword;
    await this.userRepository.save(user);
    await Promise.all([
      redisClient.del(`forgetPassword:${email}`),
      redisClient.del(`forgetPasswordCode:${code}`),
    ]);
    return { message: 'Reset password successfully' };
  }

  async getMe(id: string) {
    const cached = await this.safeGetCache(`user:${id}`);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (error) {
        console.warn('Invalid user cache format, fallback to DB:', error);
      }
    }

    const user = await this.userService.getDetailUser(id);
    if (!user) throw new Error('User not found');

    const userWithoutPassword = {
      id: user.id,
      email: user.email,
      name: user.name,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
    await this.safeSetCache(
      `user:${id}`,
      JSON.stringify(userWithoutPassword),
      900
    );
    return userWithoutPassword;
  }

  async logout(refreshToken: string) {
    try {
      const decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET) as any;

      const storedToken = await this.refreshTokenRepository.findOne({
        where: { jti: decoded.jti },
      });

      if (storedToken) {
        storedToken.revoked = true;
        await this.refreshTokenRepository.save(storedToken);
      }

      return { message: 'Logout successful' };
    } catch {
      throw new Error('Invalid refresh token');
    }
  }

  private generateJti(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}
