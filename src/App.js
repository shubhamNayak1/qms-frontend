import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider, CssBaseline } from '@mui/material';
import theme from './theme';
import { AuthProvider } from './store/AuthContext';
import { I18nProvider } from './i18n/I18nProvider';
import AppRoutes from './routes/AppRoutes';

const App = () => (
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <I18nProvider>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </I18nProvider>
  </ThemeProvider>
);

export default App;
