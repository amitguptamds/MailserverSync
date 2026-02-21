/**
 * OAuth Routes — handles OAuth callback flows for Individual OAuth (auth mode A).
 *
 * Supports both Microsoft (Azure AD) and Google OAuth2 authorization code flow.
 * These routes are UNPROTECTED — they receive callbacks from external OAuth providers.
 */

import { Router, Request, Response } from 'express';
import { db } from '../../config/database';
import { encrypt } from '../../utils/crypto';
import { logger } from '../../utils/logger';

const router = Router();

// ═══════════════ MICROSOFT OAUTH ═══════════════

/**
 * GET /auth/microsoft/authorize
 * Redirects the user to Microsoft's OAuth consent page.
 */
router.get('/microsoft/authorize', async (req: Request, res: Response) => {
    const { tenant_id, user_id, redirect_uri } = req.query;

    if (!tenant_id || !user_id) {
        return res.status(400).json({ error: 'tenant_id and user_id required' });
    }

    // Load tenant's OAuth app config
    const tenant = await db('tenants').where({ id: tenant_id }).first();
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const clientId = tenant.oauth_microsoft_client_id || process.env.MICROSOFT_CLIENT_ID;
    const redirectUri = redirect_uri || `${process.env.API_BASE_URL || 'http://localhost:4000'}/auth/microsoft/callback`;

    const scopes = [
        'openid',
        'profile',
        'email',
        'offline_access',
        'Mail.Read',
        'Mail.ReadWrite',
        'Calendars.Read',
        'Contacts.Read',
    ];

    const authUrl = new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('redirect_uri', redirectUri as string);
    authUrl.searchParams.set('scope', scopes.join(' '));
    authUrl.searchParams.set('response_mode', 'query');
    authUrl.searchParams.set('state', `${tenant_id}:${user_id}`);

    res.redirect(authUrl.toString());
});

/**
 * GET /auth/microsoft/callback
 * Receives the authorization code from Microsoft, exchanges for tokens, and stores them.
 */
router.get('/microsoft/callback', async (req: Request, res: Response) => {
    const { code, state, error } = req.query;

    if (error) {
        logger.error('Microsoft OAuth error', { error, description: req.query.error_description });
        return res.status(400).json({ error: 'OAuth authorization denied', details: error });
    }

    if (!code || !state) {
        return res.status(400).json({ error: 'Missing code or state parameter' });
    }

    const [tenantId, userId] = (state as string).split(':');
    if (!tenantId || !userId) return res.status(400).json({ error: 'Invalid state' });

    try {
        const tenant = await db('tenants').where({ id: tenantId }).first();
        const clientId = tenant?.oauth_microsoft_client_id || process.env.MICROSOFT_CLIENT_ID;
        const clientSecret = tenant?.oauth_microsoft_client_secret || process.env.MICROSOFT_CLIENT_SECRET;
        const redirectUri = `${process.env.API_BASE_URL || 'http://localhost:4000'}/auth/microsoft/callback`;

        // Exchange code for tokens
        const tokenResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type: 'authorization_code',
                client_id: clientId,
                client_secret: clientSecret,
                code: code as string,
                redirect_uri: redirectUri,
            }),
        });

        if (!tokenResponse.ok) {
            const err = await tokenResponse.text();
            throw new Error(`Token exchange failed: ${err}`);
        }

        const tokens = await tokenResponse.json() as any;

        // Store encrypted tokens
        await db('user_auth_credentials')
            .insert({
                tenant_id: tenantId,
                user_id: userId,
                platform: 'microsoft',
                auth_mode: 'individual_oauth',
                access_token_encrypted: encrypt(tokens.access_token),
                refresh_token_encrypted: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
                token_expires_at: new Date(Date.now() + (tokens.expires_in || 3600) * 1000),
                scopes: tokens.scope || '',
                status: 'active',
                last_used_at: new Date(),
            })
            .onConflict(['tenant_id', 'user_id', 'platform'])
            .merge({
                access_token_encrypted: encrypt(tokens.access_token),
                refresh_token_encrypted: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
                token_expires_at: new Date(Date.now() + (tokens.expires_in || 3600) * 1000),
                scopes: tokens.scope || '',
                status: 'active',
                last_used_at: new Date(),
                updated_at: new Date(),
            });

        logger.info('Microsoft OAuth tokens stored', { tenantId, userId });

        // Redirect to success page
        const successUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/mail-sync/credentials?status=success&platform=microsoft`;
        res.redirect(successUrl);

    } catch (err: any) {
        logger.error('Microsoft OAuth callback failed', { error: err.message });
        const errorUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/mail-sync/credentials?status=error&message=${encodeURIComponent(err.message)}`;
        res.redirect(errorUrl);
    }
});

// ═══════════════ GOOGLE OAUTH ═══════════════

/**
 * GET /auth/google/authorize
 * Redirects the user to Google's OAuth consent page.
 */
router.get('/google/authorize', async (req: Request, res: Response) => {
    const { tenant_id, user_id, redirect_uri } = req.query;

    if (!tenant_id || !user_id) {
        return res.status(400).json({ error: 'tenant_id and user_id required' });
    }

    const tenant = await db('tenants').where({ id: tenant_id }).first();
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const clientId = tenant?.oauth_google_client_id || process.env.GOOGLE_CLIENT_ID;
    const redirectUri = redirect_uri || `${process.env.API_BASE_URL || 'http://localhost:4000'}/auth/google/callback`;

    const scopes = [
        'openid',
        'email',
        'profile',
        'https://www.googleapis.com/auth/gmail.readonly',
        'https://www.googleapis.com/auth/gmail.modify',
        'https://www.googleapis.com/auth/calendar.readonly',
        'https://www.googleapis.com/auth/contacts.readonly',
    ];

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('redirect_uri', redirectUri as string);
    authUrl.searchParams.set('scope', scopes.join(' '));
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'consent');
    authUrl.searchParams.set('state', `${tenant_id}:${user_id}`);

    res.redirect(authUrl.toString());
});

/**
 * GET /auth/google/callback
 * Receives the authorization code from Google, exchanges for tokens, and stores them.
 */
router.get('/google/callback', async (req: Request, res: Response) => {
    const { code, state, error } = req.query;

    if (error) {
        logger.error('Google OAuth error', { error });
        return res.status(400).json({ error: 'OAuth authorization denied', details: error });
    }

    if (!code || !state) {
        return res.status(400).json({ error: 'Missing code or state parameter' });
    }

    const [tenantId, userId] = (state as string).split(':');
    if (!tenantId || !userId) return res.status(400).json({ error: 'Invalid state' });

    try {
        const tenant = await db('tenants').where({ id: tenantId }).first();
        const clientId = tenant?.oauth_google_client_id || process.env.GOOGLE_CLIENT_ID;
        const clientSecret = tenant?.oauth_google_client_secret || process.env.GOOGLE_CLIENT_SECRET;
        const redirectUri = `${process.env.API_BASE_URL || 'http://localhost:4000'}/auth/google/callback`;

        const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type: 'authorization_code',
                client_id: clientId,
                client_secret: clientSecret,
                code: code as string,
                redirect_uri: redirectUri,
            }),
        });

        if (!tokenResponse.ok) {
            const err = await tokenResponse.text();
            throw new Error(`Google token exchange failed: ${err}`);
        }

        const tokens = await tokenResponse.json() as any;

        await db('user_auth_credentials')
            .insert({
                tenant_id: tenantId,
                user_id: userId,
                platform: 'google',
                auth_mode: 'individual_oauth',
                access_token_encrypted: encrypt(tokens.access_token),
                refresh_token_encrypted: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
                token_expires_at: new Date(Date.now() + (tokens.expires_in || 3600) * 1000),
                scopes: tokens.scope || '',
                status: 'active',
                last_used_at: new Date(),
            })
            .onConflict(['tenant_id', 'user_id', 'platform'])
            .merge({
                access_token_encrypted: encrypt(tokens.access_token),
                refresh_token_encrypted: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
                token_expires_at: new Date(Date.now() + (tokens.expires_in || 3600) * 1000),
                scopes: tokens.scope || '',
                status: 'active',
                last_used_at: new Date(),
                updated_at: new Date(),
            });

        logger.info('Google OAuth tokens stored', { tenantId, userId });

        const successUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/mail-sync/credentials?status=success&platform=google`;
        res.redirect(successUrl);

    } catch (err: any) {
        logger.error('Google OAuth callback failed', { error: err.message });
        const errorUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/mail-sync/credentials?status=error&message=${encodeURIComponent(err.message)}`;
        res.redirect(errorUrl);
    }
});

// ═══════════════ CREDENTIAL MANAGEMENT ═══════════════

/**
 * GET /auth/credentials/:tenant_id
 * List all auth credentials for a tenant (admin view).
 */
router.get('/credentials/:tenant_id', async (req: Request, res: Response) => {
    const { tenant_id } = req.params;

    const credentials = await db('user_auth_credentials')
        .where({ tenant_id })
        .select('id', 'user_id', 'platform', 'auth_mode', 'status', 'token_expires_at', 'last_used_at', 'created_at')
        .orderBy('created_at', 'desc');

    res.json(credentials);
});

/**
 * DELETE /auth/credentials/:id
 * Revoke a specific credential.
 */
router.delete('/credentials/:id', async (req: Request, res: Response) => {
    const { id } = req.params;

    await db('user_auth_credentials').where({ id }).update({ status: 'revoked', updated_at: new Date() });
    logger.info(`Credential revoked: ${id}`);

    res.json({ success: true });
});

/**
 * POST /auth/credentials/secretary
 * Configure secretary user credentials for a tenant.
 */
router.post('/credentials/secretary', async (req: Request, res: Response) => {
    const { tenant_id, user_id, platform, secretary_email, secretary_password } = req.body;

    if (!tenant_id || !user_id || !platform || !secretary_email) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    await db('user_auth_credentials')
        .insert({
            tenant_id,
            user_id,
            platform,
            auth_mode: 'secretary_user',
            secretary_email,
            secretary_password_encrypted: secretary_password ? encrypt(secretary_password) : null,
            status: 'active',
        })
        .onConflict(['tenant_id', 'user_id', 'platform'])
        .merge({
            auth_mode: 'secretary_user',
            secretary_email,
            secretary_password_encrypted: secretary_password ? encrypt(secretary_password) : null,
            status: 'active',
            updated_at: new Date(),
        });

    res.json({ success: true });
});

/**
 * POST /auth/credentials/domain-delegation
 * Configure domain-wide delegation for a tenant.
 */
router.post('/credentials/domain-delegation', async (req: Request, res: Response) => {
    const { tenant_id, user_id, platform, service_account_key, azure_client_id, azure_client_secret, azure_tenant_id, tenant_domain } = req.body;

    if (!tenant_id || !user_id || !platform) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    await db('user_auth_credentials')
        .insert({
            tenant_id,
            user_id,
            platform,
            auth_mode: 'domain_delegation',
            service_account_key_encrypted: service_account_key ? encrypt(JSON.stringify(service_account_key)) : null,
            azure_client_id: azure_client_id || null,
            azure_client_secret_encrypted: azure_client_secret ? encrypt(azure_client_secret) : null,
            azure_tenant_id: azure_tenant_id || null,
            tenant_domain: tenant_domain || null,
            admin_consent_granted: true,
            status: 'active',
        })
        .onConflict(['tenant_id', 'user_id', 'platform'])
        .merge({
            auth_mode: 'domain_delegation',
            service_account_key_encrypted: service_account_key ? encrypt(JSON.stringify(service_account_key)) : null,
            azure_client_id: azure_client_id || null,
            azure_client_secret_encrypted: azure_client_secret ? encrypt(azure_client_secret) : null,
            azure_tenant_id: azure_tenant_id || null,
            tenant_domain: tenant_domain || null,
            admin_consent_granted: true,
            status: 'active',
            updated_at: new Date(),
        });

    res.json({ success: true });
});

export default router;
