import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';
import { loginApi, logoutApi, getMeApi } from '../api/authApi';
import { getInstallationApi } from '../api/healthApi';
import { PRODUCTS, productOfArea, rememberedInstallation, rememberInstallation } from '../utils/products';
import { getToken, setToken, removeToken, getUser, setUser } from '../utils/helpers';
import { setTestAs } from '../utils/testAs';

const AuthContext = createContext(null);

const QMS_TYPES = ['CAPA', 'DEVIATION', 'INCIDENT', 'COMPLAINT', 'CHANGE_CONTROL'];

const buildUserFromMe = (me) => ({
  id: me.id,
  name: me.fullName || me.username,
  email: me.email,
  username: me.username,
  firstName: me.firstName,
  lastName: me.lastName,
  phone: me.phone,
  department: me.department,
  departmentId: me.departmentId ?? null,
  departmentName: me.departmentName || me.department || null,
  designation: me.designation,
  employeeId: me.employeeId,
  profilePictureUrl: me.profilePictureUrl || null,
  isActive: me.isActive ?? true,
  lastLoginAt: me.lastLoginAt || null,
  mustChangePassword: me.mustChangePassword ?? false,
  roles: me.roles || [],
  permissions: me.permissionSet || [],
  permissionsByModule: me.permissionsByModule || {},
  moduleAccess: me.moduleAccess || {},
  qaHead: me.qaHead ?? false,
  sessionIdleMinutes: me.sessionIdleMinutes || null,
  mayTestAs: !!me.mayTestAs,
  testedBy: me.testedBy || null,
});

export const AuthProvider = ({ children }) => {
  const [token, setTokenState] = useState(() => getToken());
  const [user, setUserState] = useState(() => getUser());
  const [loading, setLoading] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(!!getToken());
  const [installation, setInstallation] = useState(rememberedInstallation);
  const [error, setError] = useState(null);

  // On mount: if token exists, fetch /auth/me to get fresh profile + mustChangePassword
  useEffect(() => {
    // Which products are on comes first, so no page asks for one that is not there.
    const known = getInstallationApi()
      .then(({ data }) => setInstallation(rememberInstallation(data?.data || data)))
      .catch((err) => { if (err.response) setInstallation(rememberInstallation(null)); });
    if (!getToken()) { setBootstrapping(false); return; }
    const me = getMeApi()
      .then(({ data }) => {
        const me = data?.data || data;
        const userData = buildUserFromMe(me);
        setUser(userData);
        setUserState(userData);
      })
      .catch(() => {
        removeToken();
        setTokenState(null);
        setUserState(null);
      });
    Promise.all([known, me]).finally(() => setBootstrapping(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { document.title = installation.name; }, [installation.name]);

  // The products of this installation (see utils/products). Anything that is
  // not a product, such as reports or the audit trail, is always there.
  const hasProduct = useCallback((key) => !(key in PRODUCTS) || installation.products.includes(key), [installation]);
  const hasArea = useCallback((area) => { const p = productOfArea(area); return !p || hasProduct(p); }, [hasProduct]);

  const login = useCallback(async (credentials) => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await loginApi(credentials);
      const payload = data.data || data;
      const jwt = payload.accessToken || payload.token || payload.jwt || payload.access_token;
      if (!jwt) throw new Error('Token not found in response');

      setTestAs(null);
      setToken(jwt);
      setTokenState(jwt);

      // Fetch full profile + moduleAccess + mustChangePassword
      const meRes = await getMeApi();
      const me = meRes.data?.data || meRes.data;
      const userData = buildUserFromMe(me);
      setUser(userData);
      setUserState(userData);

      return { success: true, mustChangePassword: userData.mustChangePassword };
    } catch (err) {
      // Prefer the server's own message when we have one — but guarantee a
      // sensible fallback for the three failure modes a tester is most
      // likely to hit. 401 = wrong creds (don't say "server error"),
      // 423 = account locked, 503 = cold-start on Render (first hit after
      // idle can take 30–60 s).
      const status = err.response?.status;
      const serverMsg = err.response?.data?.message || err.response?.data?.error;
      let msg;
      if (status === 401) {
        msg = serverMsg || 'Incorrect username or password.';
      } else if (status === 423) {
        msg = serverMsg
          || 'Your account is locked after too many failed attempts. Contact your administrator to unlock it.';
      } else if (status === 503 || status === 502 || status === 504) {
        msg = 'The server is waking up — please retry in a few seconds.';
      } else if (!err.response) {
        msg = 'Cannot reach the server. Check your network connection.';
      } else {
        msg = serverMsg || 'Login failed. Please try again.';
      }
      setError(msg);
      return { success: false, message: msg };
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    const ending = getToken();
    if (ending) logoutApi(ending).catch(() => {});   // the server ends the session; signing out here never waits for it
    removeToken();
    setTokenState(null);
    setUserState(null);
  }, []);

  // Called after a successful forced password change — clears the flag without a full re-login
  const clearMustChangePassword = useCallback(() => {
    setUserState((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, mustChangePassword: false };
      setUser(updated);
      return updated;
    });
  }, []);

  // Helper: check if user can access a module key (USER, QMS, DMS, LMS, REPORT, AUDIT)
  const moduleAccess = user?.moduleAccess;
  const canAccessModule = useCallback((moduleKey) => {
    if (!hasProduct(moduleKey)) return false;
    if (!moduleAccess) return true;
    if (!(moduleKey in moduleAccess)) return true;
    return moduleAccess[moduleKey] === true;
  }, [moduleAccess, hasProduct]);

  // Role helpers
  const hasRole = useCallback((role) => {
    return Array.isArray(user?.roles) && user.roles.includes(role);
  }, [user?.roles]); // eslint-disable-line react-hooks/exhaustive-deps

  const isSuperAdmin = hasRole('SUPER_ADMIN');
  // May see everyone's training and the site-wide figures, as the server decides it.
  const isOversight = !!user?.qaHead || ['SUPER_ADMIN', 'QA_MANAGER', 'TRAINING_MANAGER', 'AUDITOR'].some(hasRole);

  // Permission helpers (Phase-2 — paired with hasAuthority() on the backend).
  // user.permissions is the final effective set computed by the backend:
  //   (role perms) ∪ (user grants) \ (user revokes).
  // Prefer these over hasRole() going forward; role names stay available
  // for a handful of legacy screens.
  const permissionSet = useMemo(() => {
    const list = user?.permissions || [];
    return new Set(Array.isArray(list) ? list : []);
  }, [user?.permissions]);

  const hasPermission = useCallback((name) => {
    if (!name) return false;
    // SYSTEM_OVERRIDE is the "god bit" — mirrors backend OrgSecurityService.isSuperAdmin().
    if (permissionSet.has('SYSTEM_OVERRIDE')) return true;
    return permissionSet.has(name);
  }, [permissionSet]);

  const hasAnyPermission = useCallback((names) => {
    if (!Array.isArray(names) || names.length === 0) return false;
    if (permissionSet.has('SYSTEM_OVERRIDE')) return true;
    return names.some((n) => permissionSet.has(n));
  }, [permissionSet]);

  // QMS record rights, e.g. canQms('CAPA', 'CREATE'). The system administrator
  // reads QMS records but never works on them, whatever the override says.
  const canQms = useCallback((type, action) => (
    !isSuperAdmin && !permissionSet.has('SYSTEM_OVERRIDE') && permissionSet.has(`${type}_${action}`)
  ), [permissionSet, isSuperAdmin]);
  // Whether the person may open quality records of this kind, or of any kind.
  const seesQms = useCallback((type) => isSuperAdmin || permissionSet.has('SYSTEM_OVERRIDE')
    || (type ? [type] : QMS_TYPES).some((t) => permissionSet.has(`${t}_VIEW`)), [permissionSet, isSuperAdmin]);

  return (
    <AuthContext.Provider value={{
      token, user, loading, bootstrapping, error,
      login, logout, clearMustChangePassword,
      isAuthenticated: !!token,
      mustChangePassword: user?.mustChangePassword ?? false,
      appName: installation.name,
      products: installation.products,
      hasProduct,
      hasArea,
      canAccessModule,
      hasRole,
      isSuperAdmin,
      isOversight,
      hasPermission,
      hasAnyPermission,
      canQms,
      seesQms,
      permissions: permissionSet,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
