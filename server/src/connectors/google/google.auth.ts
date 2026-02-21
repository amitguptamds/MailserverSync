import { google, Auth } from 'googleapis';
import { logger } from '../../utils/logger';
import { decrypt } from '../../utils/crypto';

/**
 * Creates a Google auth client using service account with domain-wide delegation.
 * The service account impersonates individual users to access their Gmail, Calendar, and Contacts.
 */
export async function createGoogleAuthClient(
    serviceAccountKeyJson: string,
    impersonateEmail: string,
    scopes: string[]
): Promise<Auth.JWT> {
    const key = JSON.parse(serviceAccountKeyJson);

    const auth = new google.auth.JWT({
        email: key.client_email,
        key: key.private_key,
        scopes,
        subject: impersonateEmail, // impersonate this user
    });

    // Authorize (this validates the service account key and gets an access token)
    await auth.authorize();

    logger.debug(`Google auth client created for ${impersonateEmail}`, {
        serviceAccountEmail: key.client_email,
        scopes,
    });

    return auth;
}

/**
 * Default scopes for read-only access.
 */
export const GOOGLE_SCOPES = {
    GMAIL_READONLY: 'https://www.googleapis.com/auth/gmail.readonly',
    GMAIL_MODIFY: 'https://www.googleapis.com/auth/gmail.modify',
    CALENDAR_READONLY: 'https://www.googleapis.com/auth/calendar.readonly',
    CALENDAR_EVENTS: 'https://www.googleapis.com/auth/calendar.events',
    CONTACTS_READONLY: 'https://www.googleapis.com/auth/contacts.readonly',
    CONTACTS: 'https://www.googleapis.com/auth/contacts',
};

/**
 * Build Google auth client from stored tenant credentials.
 */
export async function buildGoogleAuthFromDb(
    credentialRecord: any,
    impersonateEmail: string,
    scopes?: string[]
): Promise<Auth.JWT> {
    if (!credentialRecord.google_service_account_key_encrypted) {
        throw new Error('No Google service account key configured for this tenant');
    }

    const serviceAccountKeyJson = decrypt(credentialRecord.google_service_account_key_encrypted);
    const defaultScopes = credentialRecord.google_scopes || [
        GOOGLE_SCOPES.GMAIL_READONLY,
        GOOGLE_SCOPES.CALENDAR_READONLY,
        GOOGLE_SCOPES.CONTACTS_READONLY,
    ];

    return createGoogleAuthClient(
        serviceAccountKeyJson,
        impersonateEmail,
        scopes || defaultScopes
    );
}
