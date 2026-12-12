import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Card, CardContent, Typography, Link, Alert, Avatar } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { ROUTES } from '../../utils/constants';

const ForgotPasswordPage = () => (
  <Box
    sx={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      p: 2,
      background: 'linear-gradient(135deg, #0D47A1 0%, #1565C0 50%, #00897B 100%)',
    }}
  >
    <Card sx={{ maxWidth: 420, width: '100%' }}>
      <CardContent sx={{ p: 4 }}>
        <Box sx={{ textAlign: 'center', mb: 2 }}>
          <Avatar sx={{ bgcolor: 'primary.main', mx: 'auto', mb: 1.5, width: 48, height: 48 }}>
            <LockOutlinedIcon />
          </Avatar>
          <Typography variant="h6" fontWeight={700}>Forgot your password?</Typography>
        </Box>

        <Alert severity="info" sx={{ mb: 2 }}>
          Self-service password reset is coming in a future release. For now, please
          contact your QMS administrator — they can reset your password from the
          Admin → Users panel.
        </Alert>

        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Your administrator will issue a one-time temporary password that you'll
          be required to change at next login.
        </Typography>

        <Box sx={{ textAlign: 'center', mt: 2 }}>
          <Link component={RouterLink} to={ROUTES.LOGIN} underline="hover" fontWeight={500}>
            ← Back to sign in
          </Link>
        </Box>
      </CardContent>
    </Card>
  </Box>
);

export default ForgotPasswordPage;
