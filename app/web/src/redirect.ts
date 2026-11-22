import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge';

// Hands the Entra ID response back to the app (popup/iframe) or returns to the start page (redirect).
broadcastResponseToMainFrame().catch((error: unknown) => {
  console.error('Sign-in response could not be processed', error);
  window.location.replace('/');
});
