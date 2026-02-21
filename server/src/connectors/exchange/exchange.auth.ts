import {
    ExchangeService,
    ExchangeVersion,
    WebCredentials,
    OAuthCredentials,
    Uri,
    ConnectingIdType,
    ImpersonatedUserId,
} from 'ews-javascript-api';
import { logger } from '../../utils/logger';
import { decrypt } from '../../utils/crypto';

export interface ExchangeCredentials {
    authMethod: 'ntlm' | 'oauth2';
    username?: string;
    password?: string;
    domain?: string;
    ewsUrl?: string;
    clientId?: string;
    clientSecret?: string;
    tenantId?: string;
}

/**
 * Creates and configures an EWS ExchangeService instance for a tenant.
 */
export async function createExchangeService(
    credentials: ExchangeCredentials,
    impersonateEmail?: string
): Promise<ExchangeService> {
    const service = new ExchangeService(ExchangeVersion.Exchange2013_SP1);

    if (credentials.authMethod === 'ntlm') {
        if (!credentials.username || !credentials.password || !credentials.ewsUrl) {
            throw new Error('NTLM auth requires username, password, and ewsUrl');
        }
        service.Credentials = new WebCredentials(credentials.username, credentials.password);
        service.Url = new Uri(credentials.ewsUrl);
    } else if (credentials.authMethod === 'oauth2') {
        if (!credentials.clientId || !credentials.clientSecret || !credentials.tenantId) {
            throw new Error('OAuth2 auth requires clientId, clientSecret, and tenantId');
        }
        const accessToken = await getOAuth2Token(
            credentials.clientId,
            credentials.clientSecret,
            credentials.tenantId
        );
        service.Credentials = new OAuthCredentials(accessToken);
        service.Url = new Uri('https://outlook.office365.com/EWS/Exchange.asmx');
    } else {
        throw new Error(`Unsupported auth method: ${credentials.authMethod}`);
    }

    if (impersonateEmail) {
        service.ImpersonatedUserId = new ImpersonatedUserId(
            ConnectingIdType.SmtpAddress,
            impersonateEmail
        );
    }

    return service;
}

async function getOAuth2Token(
    clientId: string,
    clientSecret: string,
    tenantId: string
): Promise<string> {
    const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
    const body = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        scope: 'https://outlook.office365.com/.default',
        grant_type: 'client_credentials',
    });

    const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OAuth2 token request failed: ${response.status} - ${errorText}`);
    }

    const data = (await response.json()) as { access_token: string };
    return data.access_token;
}

export function buildCredentialsFromDb(record: any): ExchangeCredentials {
    const creds: ExchangeCredentials = {
        authMethod: record.auth_method,
        ewsUrl: record.exchange_ews_url,
        domain: record.exchange_domain,
    };

    if (record.auth_method === 'ntlm') {
        if (record.exchange_username_encrypted) creds.username = decrypt(record.exchange_username_encrypted);
        if (record.exchange_password_encrypted) creds.password = decrypt(record.exchange_password_encrypted);
    } else if (record.auth_method === 'oauth2') {
        creds.clientId = record.exchange_client_id;
        creds.tenantId = record.exchange_tenant_id;
        if (record.exchange_client_secret_encrypted) creds.clientSecret = decrypt(record.exchange_client_secret_encrypted);
    }

    return creds;
}
