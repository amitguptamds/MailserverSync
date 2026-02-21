/**
 * IAuthStrategy — Authentication strategy interface.
 *
 * Three implementations per platform:
 *   (a) IndividualOAuthStrategy  — user connects own email
 *   (b) SecretaryUserStrategy    — one user impersonates others
 *   (c) DomainDelegationStrategy — admin grants org-wide access
 */

import { AuthMode, AuthSession, AuthCredential, Platform } from '../types';

export interface IAuthStrategy {
    readonly mode: AuthMode;
    readonly platform: Platform;

    /**
     * Create an authenticated session.
     * For secretary/delegation modes, userId is the target user to access.
     */
    getSession(credential: AuthCredential, targetUserId?: string): Promise<AuthSession>;

    /**
     * Refresh an expired session.
     */
    refreshSession(session: AuthSession): Promise<AuthSession>;

    /**
     * Revoke a session (cleanup on disconnect).
     */
    revokeSession(session: AuthSession): Promise<void>;

    /**
     * Validate that the credential is still valid (test connection).
     */
    validateCredential(credential: AuthCredential): Promise<boolean>;
}
