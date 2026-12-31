import React from 'react';
import { Button, Card, Typography } from '@mui/material';
import { Inventory2Outlined as ProductIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../utils/constants';
import { PRODUCTS } from '../utils/products';

/** Shown for an old link or bookmark into a product this installation does not have. */
const NotInstalledPage = ({ product }) => {
  const navigate = useNavigate();
  return (
    <Card sx={{ maxWidth: 560, mx: 'auto', mt: 6, p: 4, textAlign: 'center' }}>
      <ProductIcon sx={{ fontSize: 44, color: 'text.disabled', mb: 1 }} />
      <Typography variant="h6">{PRODUCTS[product].label} ({product}) is not part of this installation</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>
        Contact BaserasTech if your company wants to use it.
      </Typography>
      <Button variant="contained" onClick={() => navigate(ROUTES.DASHBOARD)}>Go to the dashboard</Button>
    </Card>
  );
};

export default NotInstalledPage;
