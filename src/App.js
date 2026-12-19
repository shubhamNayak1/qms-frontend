import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider, CssBaseline } from '@mui/material';
import theme from './theme';
import { AuthProvider } from './store/AuthContext';
import { I18nProvider } from './i18n/I18nProvider';
import { LiveAnnouncerProvider } from './a11y/LiveAnnouncer';
import AppRoutes from './routes/AppRoutes';
import ESignProvider from './components/ESignProvider';

const App = () => (
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <I18nProvider>
      <LiveAnnouncerProvider>
        <BrowserRouter>
          <AuthProvider>
            <ESignProvider>
              <AppRoutes />
            </ESignProvider>
          </AuthProvider>
        </BrowserRouter>
      </LiveAnnouncerProvider>
    </I18nProvider>
  </ThemeProvider>
);

export default App;
