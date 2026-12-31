import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';
import { ROUTES } from '../utils/constants';
import Loader from '../components/Loader';
import NotInstalledPage from '../pages/NotInstalledPage';

/**
 * Wraps a route and redirects to /dashboard if the user
 * does not have access to the given moduleKey. With `product`, only the
 * product has to be part of the installation; the page needs no further right.
 */
const ModuleRoute = ({ moduleKey, product, children }) => {
  const { bootstrapping, canAccessModule, hasProduct } = useAuth();

  if (bootstrapping) return <Loader />;
  if (!hasProduct(moduleKey)) return <NotInstalledPage product={moduleKey} />;

  if (!product && !canAccessModule(moduleKey)) {
    return <Navigate to={ROUTES.DASHBOARD} replace />;
  }

  return children;
};

export default ModuleRoute;
