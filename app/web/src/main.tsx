import { MsalProvider } from '@azure/msal-react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initAnalytics } from './analytics';
import { wakeApi } from './api';
import { App } from './App';
import { initializeAuth, msalInstance } from './auth';
import './styles.css';

wakeApi();
initAnalytics();

initializeAuth().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <MsalProvider instance={msalInstance}>
        <App />
      </MsalProvider>
    </StrictMode>,
  );
});
