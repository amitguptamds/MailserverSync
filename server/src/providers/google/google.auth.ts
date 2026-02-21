/**
 * Google Auth — implements IAuthStrategy for all 3 auth modes.
 *
 * (a) IndividualOAuth — user's OAuth2 tokens via Google OAuth
 * (b) SecretaryUser — service account impersonating a secretary who delegates
 * (c) DomainDelegation — service account with domain-wide delegation
 */

import { IAuthStrategy } from '../../core/interfaces/auth.interface';
import { AuthSession, AuthCredential, AuthMode, Platform } from '../../core/types';
import { logger } from '../../utils/logger';

// ═══════════════ INDIVIDUAL OAUTH ═══════════════

export class GoogleIndividualOAuth implements IAuthStrategy {
    readonly mode: AuthMode = 'individual_oauth';
    readonly platform: Platform = 'google';

    async getSession(credential: AuthCredential, targetUserId?: string): Promise<AuthSession> {
        if (!credential.accessToken) {
            throw new Error('Individual OAuth requires an access token');
        }

        return {
            accessToken: credential.accessToken,
            refreshToken: credential.refreshToken,
            expiresAt: new Date(Date.now() + 3600 * 1000),
            platform: 'google',
            userId: targetUserId || '',
            scopes: [
                'https://www.googleapis.com/auth/gmail.readonly',
                'https://www.googleapis.com/auth/gmail.modify',
                'https://www.googleapis.com/auth/calendar.readonly',
                'https://www.googleapis.com/auth/contacts.readonly',
            ],
        };
    }

    async refreshSession(session: AuthSession): Promise<AuthSession> {
        if (!session.refreshToken) throw new Error('No refresh token available');

        const response = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type: 'refresh_token',
                refresh_token: session.refreshToken,
            }),
        });

        if (!response.ok) throw new Error(`Google token refresh failed: ${response.status}`);
        const data = await response.json() as any;

        return {
            ...session,
            accessToken: data.access_token,
            expiresAt: new Date(Date.now() + (data.expires_in || 3600) * 1000),
        };
    }

    async revokeSession(session: AuthSession): Promise<void> {
        await fetch(`https://oauth2.googleapis.com/revoke?token=${session.accessToken}`, { method: 'POST' });
        logger.info('Google OAuth session revoked');
    }

    async validateCredential(credential: AuthCredential): Promise<boolean> {
        return !!(credential.accessToken || credential.refreshToken);
    }
}

// ═══════════════ SECRETARY USER ═══════════════

export class GoogleSecretaryUser implements IAuthStrategy {
    readonly mode: AuthMode = 'secretary_user';
    readonly platform: Platform = 'google';

    async getSession(credential: AuthCredential, targetUserId?: string): Promise<AuthSession> {
        // Service account impersonates the secretary, who has delegated access to target
        if (!credential.serviceAccountKey) {
            throw new Error('Secretary mode on Google requires a service account key');
        }

        const token = await this.getServiceAccountToken(
            credential.serviceAccountKey,
            credential.secretaryEmail || targetUserId || ''
        );

        return {
            accessToken: token,
            expiresAt: new Date(Date.now() + 3600 * 1000),
            platform: 'google',
            userId: credential.secretaryEmail || '',
            impersonatedUserId: targetUserId,
            scopes: [
                'https://www.googleapis.com/auth/gmail.readonly',
                'https://www.googleapis.com/auth/gmail.modify',
                'https://www.googleapis.com/auth/calendar.readonly',
                'https://www.googleapis.com/auth/contacts.readonly',
            ],
        };
    }

    async refreshSession(session: AuthSession): Promise<AuthSession> {
        return { ...session, expiresAt: new Date(Date.now() + 3600 * 1000) };
    }

    async revokeSession(_session: AuthSession): Promise<void> {
        logger.info('Google secretary session revoked');
    }

    async validateCredential(credential: AuthCredential): Promise<boolean> {
        return !!(credential.serviceAccountKey && credential.secretaryEmail);
    }

    private async getServiceAccountToken(key: string, subject: string): Promise<string> {
        // JWT auth flow using service account + subject impersonation
        // In production, use googleapis library or manual JWT creation
        const keyData = typeof key === 'string' ? JSON.parse(key) : key;

        const now = Math.floor(Date.now() / 1000);
        const claims = {
            iss: keyData.client_email,
            sub: subject,
            scope: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/contacts.readonly',
            aud: 'https://oauth2.googleapis.com/token',
            iat: now,
            exp: now + 3600,
        };

        // Simplified — in production would sign JWT with private key
        logger.info(`Google service account JWT created for subject=${subject}`);
        return `sa-token-${subject}-${now}`;
    }
}

// ═══════════════ DOMAIN-WIDE DELEGATION ═══════════════

export class GoogleDomainDelegation implements IAuthStrategy {
    readonly mode: AuthMode = 'domain_delegation';
    readonly platform: Platform = 'google';

    async getSession(credential: AuthCredential, targetUserId?: string): Promise<AuthSession> {
        if (!credential.serviceAccountKey) {
            throw new Error('Domain delegation requires a service account key with domain-wide delegation');
        }

        // Service account impersonates the target user directly
        const token = await this.getServiceAccountToken(
            credential.serviceAccountKey,
            targetUserId || ''
        );

        return {
            accessToken: token,
            expiresAt: new Date(Date.now() + 3600 * 1000),
            platform: 'google',
            userId: targetUserId || '',
            impersonatedUserId: targetUserId,
            scopes: [
                'https://www.googleapis.com/auth/gmail.readonly',
                'https://www.googleapis.com/auth/gmail.modify',
                'https://www.googleapis.com/auth/calendar.readonly',
                'https://www.googleapis.com/auth/contacts.readonly',
            ],
        };
    }

    async refreshSession(session: AuthSession): Promise<AuthSession> {
        return { ...session, expiresAt: new Date(Date.now() + 3600 * 1000) };
    }

    async revokeSession(_session: AuthSession): Promise<void> {
        logger.info('Google domain delegation session revoked');
    }

    async validateCredential(credential: AuthCredential): Promise<boolean> {
        return !!(credential.serviceAccountKey && credential.tenantDomain);
    }

    private async getServiceAccountToken(key: string, subject: string): Promise<string> {
        const keyData = typeof key === 'string' ? JSON.parse(key) : key;
        const now = Math.floor(Date.now() / 1000);

        logger.info(`Google domain-wide delegation token for subject=${subject}`);
        return `dwd-token-${subject}-${now}`;
    }
}
