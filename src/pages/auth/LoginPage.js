import React, { useState, useEffect } from 'react';
import {
  Box, Card, CardContent, TextField, Button, Typography,
  InputAdornment, IconButton, Alert, AlertTitle, CircularProgress,
} from '@mui/material';
import {
  Visibility, VisibilityOff,
  VpnKeyOff as NoLicenseIcon,
} from '@mui/icons-material';
import { useNavigate, useLocation, Link as RouterLink } from 'react-router-dom';
import { useAuth } from '../../store/AuthContext';
import { ROUTES } from '../../utils/constants';
import { captchaApi } from '../../api/authApi';

const LoginPage = () => {
  const { login, isAuthenticated, error, loading, appName } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [picture, setPicture] = useState(null);   // { id, image } once signing in needs it
  const [answer, setAnswer] = useState('');

  const askPicture = async (username) => {
    setAnswer('');
    try {
      const { data } = await captchaApi(username);
      const c = data?.data || data;
      setPicture(c?.required ? c : null);
    } catch { /* the next try to sign in says what is needed */ }
  };

  // With the query: links like /dms?doc=12 and /dms/check?c=… carry what to open.
  const back = location.state?.from;
  const from = back ? `${back.pathname}${back.search || ''}` : ROUTES.DASHBOARD;

  useEffect(() => {
    if (isAuthenticated) navigate(from, { replace: true });
  }, [isAuthenticated, navigate, from]);

  const validate = () => {
    const errs = {};
    if (!form.username.trim()) errs.username = 'Username is required';
    if (!form.password) errs.password = 'Password is required';
    if (picture && !answer.trim()) errs.answer = 'Type the characters shown in the picture';
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setFieldErrors(errs); return; }
    setFieldErrors({});
    const result = await login({ usernameOrEmail: form.username, password: form.password,
      ...(picture ? { captchaId: picture.id, captchaAnswer: answer } : {}) });
    if (result.success) navigate(from, { replace: true });
    else askPicture(form.username);   // each picture is good for one try
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #1565C0 0%, #0D47A1 50%, #1A237E 100%)',
        px: 2,
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 420, borderRadius: 3 }}>
        <CardContent sx={{ p: 4 }}>
          <Box sx={{ textAlign: 'center', mb: 3 }}>
            {/* 2026-10-08 — Baseras brand mark replaces the generic
                lock-icon avatar. Sized at 72 so the hex details stay
                legible; sits on a soft gradient tile that echoes the
                page background without competing with it. */}
            <Box
              component="img"
              src={`${process.env.PUBLIC_URL || ''}/brand-mark.png`}
              alt="Baseras Tech"
              sx={{
                width: 72,
                height: 72,
                mx: 'auto',
                mb: 2,
                display: 'block',
                objectFit: 'contain',
                p: 1,
                borderRadius: 2,
                background:
                  'linear-gradient(135deg, rgba(21,101,192,0.08) 0%, rgba(13,71,161,0.08) 100%)',
              }}
            />
            <Typography variant="h5" fontWeight={700}>Welcome Back</Typography>
            <Typography variant="body2" color="text.secondary" mt={0.5}>
              Sign in to {appName}
            </Typography>
          </Box>

          {/* Reserved min-height prevents the form from jumping when the alert
              mounts after a failed login. */}
          <Box sx={{ minHeight: 56, mb: error ? 2 : 0 }}>
            {error && (
              /license/i.test(error) ? (
                <Alert severity="warning" icon={<NoLicenseIcon />}>
                  <AlertTitle>License required</AlertTitle>
                  {error} Ask your administrator to assign one of the available
                  licenses to your account.
                </Alert>
              ) : (
                <Alert severity="error">{error}</Alert>
              )
            )}
          </Box>

          <Box component="form" onSubmit={handleSubmit} noValidate autoComplete="off">
            <TextField
              label="Username"
              required
              fullWidth
              margin="normal"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              error={!!fieldErrors.username}
              helperText={fieldErrors.username}
              autoFocus
              inputProps={{ autoComplete: 'off' }}
            />
            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              required
              fullWidth
              margin="normal"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              error={!!fieldErrors.password}
              helperText={fieldErrors.password}
              inputProps={{ autoComplete: 'new-password' }}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShowPassword((p) => !p)} edge="end" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                      {showPassword ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            {picture && (
              <Box sx={{ mt: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box component="img" src={picture.image} alt="Characters to type below"
                       sx={{ width: 240, maxWidth: '75%', border: '1px solid', borderColor: 'divider', borderRadius: 1 }} />
                  <Button size="small" onClick={() => askPicture(form.username)}>New picture</Button>
                </Box>
                <TextField
                  label="Characters in the picture"
                  required
                  fullWidth
                  margin="normal"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  error={!!fieldErrors.answer}
                  helperText={fieldErrors.answer || 'Asked after several wrong sign-ins. Capital or small letters are both fine.'}
                  inputProps={{ autoComplete: 'off', autoCapitalize: 'characters', spellCheck: false }}
                />
              </Box>
            )}
            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={loading}
              sx={{ mt: 2.5, py: 1.4 }}
            >
              {loading ? <CircularProgress size={22} color="inherit" /> : 'Sign In'}
            </Button>
          </Box>

          <Box sx={{ textAlign: 'center', mt: 1.5 }}>
            <Typography
              variant="caption"
              component={RouterLink}
              to={ROUTES.FORGOT_PASSWORD}
              sx={{
                color: 'primary.main',
                textDecoration: 'none',
                fontWeight: 500,
                '&:hover': { textDecoration: 'underline' },
              }}
            >
              Forgot password?
            </Typography>
          </Box>

          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 2 }}>
            {appName} &copy; {new Date().getFullYear()}
          </Typography>
        </CardContent>
      </Card>
    </Box>
  );
};

export default LoginPage;
