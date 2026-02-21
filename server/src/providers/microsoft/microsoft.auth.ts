/**
 * Microsoft Auth — implements IAuthStrategy for all 3 auth modes.
 *
 * (a) IndividualOAuth — user's own OAuth2 tokens via Azure AD
 * (b) SecretaryUser — EWS credentials + X-AnchorMailbox impersonation
 * (c) DomainDelegation — App registration with admin consent → Graph API
 */

import { IAuthStrategy } from '../../core/interfaces/auth.interface';
import { AuthSession, AuthCredential, AuthMode, Platform } from '../../core/types';
import { logger } from '../../utils/logger';

// ═══════════════ INDIVIDUAL OAUTH ═══════════════

export class MicrosoftIndividualOAuth implements IAuthStrategy {
    readonly mode: AuthMode = 'individual_oauth';
    readonly platform: Platform = 'microsoft';

    async getSession(credential: AuthCredential, targetUserId?: string): Promise<AuthSession> {
        if (!credential.accessToken) {
            throw new Error('Individual OAuth requires an access token');
        }

        return {
            accessToken: credential.accessToken,
            refreshToken: credential.refreshToken,
            expiresAt: new Date(Date.now() + 3600 * 1000), // 1 hour default
            platform: 'microsoft',
            userId: targetUserId || credential.impersonateEmail || '',
            scopes: ['Mail.Read', 'Mail.ReadWrite', 'Calendars.Read', 'Contacts.Read'],
        };
    }

    async refreshSession(session: AuthSession): Promise<AuthSession> {
        if (!session.refreshToken) throw new Error('No refresh token available');

        // In production: call Azure AD token endpoint with refresh_token grant
        logger.info(`Refreshing Microsoft OAuth token for user=${session.userId}`);

        const response = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type: 'refresh_token',
                refresh_token: session.refreshToken,
                scope: session.scopes?.join(' ') || '',
            }),
        });

        if (!response.ok) throw new Error(`Token refresh failed: ${response.status}`);

        const data = await response.json() as any;

        return {
            ...session,
            accessToken: data.access_token,
            refreshToken: data.refresh_token || session.refreshToken,
            expiresAt: new Date(Date.now() + (data.expires_in || 3600) * 1000),
        };
    }

    async revokeSession(_session: AuthSession): Promise<void> {
        // Microsoft doesn't have a simple revoke endpoint for OAuth tokens
        logger.info('Microsoft OAuth session revoked (token will expire naturally)');
    }

    async validateCredential(credential: AuthCredential): Promise<boolean> {
        return !!(credential.accessToken || credential.refreshToken);
    }
}

// ═══════════════ SECRETARY USER ═══════════════

export class MicrosoftSecretaryUser implements IAuthStrategy {
    readonly mode: AuthMode = 'secretary_user';
    readonly platform: Platform = 'microsoft';

    async getSession(credential: AuthCredential, targetUserId?: string): Promise<AuthSession> {
        if (!credential.secretaryEmail) {
            throw new Error('Secretary user mode requires secretary email');
        }

        // For EWS: authenticate as secretary, set impersonation header
        // For Graph API: use secretary's token with /users/{targetUserId} endpoint
        logger.info(`Secretary auth: ${credential.secretaryEmail} impersonating ${targetUserId}`);

        return {
            accessToken: '', // Will be set by the adapter using EWS credentials
            platform: 'microsoft',
            userId: credential.secretaryEmail,
            impersonatedUserId: targetUserId || credential.impersonateEmail,
            expiresAt: new Date(Date.now() + 3600 * 1000),
        };
    }

    async refreshSession(session: AuthSession): Promise<AuthSession> {
        // Secretary credentials don't expire in the same way
        return { ...session, expiresAt: new Date(Date.now() + 3600 * 1000) };
    }

    async revokeSession(_session: AuthSession): Promise<void> {
        logger.info('Secretary session revoked');
    }

    async validateCredential(credential: AuthCredential): Promise<boolean> {
        return !!(credential.secretaryEmail && (credential.secretaryPassword || credential.accessToken));
    }
}

// ═══════════════ DOMAIN-WIDE DELEGATION ═══════════════

export class MicrosoftDomainDelegation implements IAuthStrategy {
    readonly mode: AuthMode = 'domain_delegation';
    readonly platform: Platform = 'microsoft';

    async getSession(credential: AuthCredential, targetUserId?: string): Promise<AuthSession> {
        if (!credential.azureClientId || !credential.azureClientSecret) {
            throw new Error('Domain delegation requires Azure app registration (clientId + secret)');
        }

        // Client credentials flow — app-level permissions
        const tokenUrl = `https://login.microsoftonline.com/${credential.azureTenantId || 'common'}/oauth2/v2.0/token`;

        const response = await fetch(tokenUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type: 'client_credentials',
                client_id: credential.azureClientId,
                client_secret: credential.azureClientSecret,
                scope: 'https://graph.microsoft.com/.default',
            }),
        });

        if (!response.ok) {
            throw new Error(`Azure AD client credentials flow failed: ${response.status}`);
        }

        const data = await response.json() as any;

        return {
            accessToken: data.access_token,
            expiresAt: new Date(Date.now() + (data.expires_in || 3600) * 1000),
            platform: 'microsoft',
            userId: targetUserId || '',
            impersonatedUserId: targetUserId,
            scopes: ['https://graph.microsoft.com/.default'],
        };
    }

    async refreshSession(session: AuthSession): Promise<AuthSession> {
        // Client credentials flow — just re-authenticate
        logger.info('Re-authenticating Microsoft domain delegation');
        // Would need original credential to re-auth; in practice, store and reload
        return session;
    }

    async revokeSession(_session: AuthSession): Promise<void> {
        logger.info('Domain delegation session revoked');
    }

    async validateCredential(credential: AuthCredential): Promise<boolean> {
        return !!(credential.azureClientId && credential.azureClientSecret && credential.adminConsentGranted);
    }
}
