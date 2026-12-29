import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { BCRYPT_COST, JWT_ALGORITHM, SESSION_TTL_MS } from '../config/authConfig';
import { UserRepository } from '../repositories/userRepository';
import { Role } from '@prisma/client';
import { conflict, unauthorized } from '../errors/httpError';

export interface RegisterInput {
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResult {
  user: {
    id: string;
    email: string;
    role: Role;
  };
  token: string;
}

export class AuthService {
  constructor(private readonly userRepository: UserRepository) {}

  private createToken(user: { id: string; email: string; role: Role }): string {
    return jwt.sign({ sub: user.id, email: user.email, role: user.role }, env.JWT_SECRET, {
      algorithm: JWT_ALGORITHM,
      expiresIn: SESSION_TTL_MS / 1000, // 8 hour session timeout for family use case
    });
  }

  private createAuthResult(user: { id: string; email: string; role: Role }): AuthResult {
    return {
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      token: this.createToken(user),
    };
  }

  async register(input: RegisterInput): Promise<AuthResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existingUser = await this.userRepository.findByEmail(normalizedEmail);

    if (existingUser) {
      throw conflict('Email already registered.', 'EMAIL_TAKEN');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
    const user = await this.userRepository.create({
      email: normalizedEmail,
      passwordHash,
    });

    return this.createAuthResult(user);
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await this.userRepository.findByEmail(normalizedEmail);

    if (!user) {
      throw unauthorized('Invalid credentials.', 'INVALID_CREDENTIALS');
    }

    if (!user.passwordHash) {
      throw unauthorized('Invalid credentials.', 'INVALID_CREDENTIALS');
    }

    const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw unauthorized('Invalid credentials.', 'INVALID_CREDENTIALS');
    }

    return this.createAuthResult(user);
  }

  async loginWithGoogle(idToken: string): Promise<AuthResult> {
    let payload: any;

    try {
      const client = new OAuth2Client(env.GOOGLE_CLIENT_ID);
      const ticket = await client.verifyIdToken({
        idToken,
        audience: env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch (error) {
      throw unauthorized('Google authentication failed.', 'GOOGLE_AUTH_FAILED');
    }

    if (!payload || payload.email_verified !== true) {
      throw unauthorized('Google email is not verified.', 'GOOGLE_AUTH_FAILED');
    }

    const googleId = payload.sub;
    const email = payload.email?.trim().toLowerCase();

    if (!email) {
      throw unauthorized('Google account email is missing.', 'GOOGLE_AUTH_FAILED');
    }

    const existingByGoogleId = await this.userRepository.findByGoogleId(googleId);
    if (existingByGoogleId) {
      return this.createAuthResult(existingByGoogleId);
    }

    const existingByEmail = await this.userRepository.findByEmail(email);
    if (existingByEmail) {
      const linkedUser = await this.userRepository.linkGoogleAccount(existingByEmail.id, googleId);
      return this.createAuthResult(linkedUser);
    }

    const createdUser = await this.userRepository.create({
      email,
      passwordHash: null,
      googleId,
      role: Role.STUDENT,
    });

    return this.createAuthResult(createdUser);
  }
}
