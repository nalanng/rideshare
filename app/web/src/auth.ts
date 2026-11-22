import {
  EventType,
  InteractionRequiredAuthError,
  PublicClientApplication,
  type AuthenticationResult,
  type EventMessage,
} from '@azure/msal-browser';
import { config } from './config';

export const loginRequest = { scopes: [config.apiScope] };

export const msalInstance = new PublicClientApplication({
  auth: {
    clientId: config.spaClientId,
    authority: `https://login.microsoftonline.com/${config.tenantId}`,
    redirectUri: `${window.location.origin}/redirect.html`,
    postLogoutRedirectUri: window.location.origin,
  },
  cache: { cacheLocation: 'sessionStorage' },
});

export async function initializeAuth(): Promise<void> {
  await msalInstance.initialize();
  msalInstance.addEventCallback((event: EventMessage) => {
    if (event.eventType === EventType.LOGIN_SUCCESS && event.payload) {
      msalInstance.setActiveAccount((event.payload as AuthenticationResult).account);
    }
  });
  const result = await msalInstance.handleRedirectPromise();
  const account = result?.account ?? msalInstance.getAllAccounts()[0];
  if (account) msalInstance.setActiveAccount(account);
}

/** Access token for the API; falls back to an interactive redirect when consent or MFA is needed. */
export async function getApiToken(): Promise<string> {
  const account = msalInstance.getActiveAccount();
  if (!account) {
    await msalInstance.loginRedirect(loginRequest);
    throw new Error('Redirecting to sign-in');
  }
  try {
    const result = await msalInstance.acquireTokenSilent({ ...loginRequest, account });
    return result.accessToken;
  } catch (error) {
    if (error instanceof InteractionRequiredAuthError) {
      await msalInstance.acquireTokenRedirect({ ...loginRequest, account });
    }
    throw error;
  }
}
