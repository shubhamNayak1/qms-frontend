import axios from 'axios';
import { getToken, removeToken, getUser } from '../utils/helpers';
import { ROUTES } from '../utils/constants';
import { requestESignature } from '../components/ESignProvider';
import {
  ESIGN_HEADER, needsSignature, describeChange, takeSignature, touchSignature, clearSignature,
} from './esignSession';

// All successful API calls return response.data where:
//   response.data.success       = true/false
//   response.data.data          = actual payload
//   response.data.data.content  = array (paginated responses)
//   response.data.data.totalElements = total count (paginated responses)

// 60s default so a cold-booted backend (Render free tier spin-up, first
// Hibernate query after warmup) has room to answer before the browser aborts.
// File uploads override this per-request via FormData calls.
const apiClient = axios.create({
  baseURL: process.env.REACT_APP_API_BASE_URL || 'http://localhost:8080',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 60000,
});

// Attach JWT to every request
apiClient.interceptors.request.use(
  (config) => {
    const token = getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// 21 CFR Part 11 — every change (create / update / disable / void / workflow
// move) is electronically signed. A change request with no signature of the
// current action opens the signature dialog (password + reason); the server
// verifies the password and answers with a token, sent here as X-ESign-Token.
// Several requests at once share one dialog.
let signing = null;

const currentUserId = () => getUser()?.id ?? null;

const signFor = (config) => {
  if (!signing) {
    signing = requestESignature({
      meaning: config.esignMeaning || describeChange(config.method, config.url),
      recordRef: config.esignRecordRef,
      defaultReason: config.esignReason,
      actionLabel: 'Sign & save',
    }).then(() => takeSignature())
      .finally(() => { signing = null; });
  }
  return signing;
};

apiClient.interceptors.request.use(async (config) => {
  if (!getToken() || config.skipESign || config.headers?.[ESIGN_HEADER]) return config;
  if (!needsSignature(config.method, config.url, currentUserId())) return config;
  let sig = takeSignature();
  if (!sig) sig = await signFor(config);
  if (!sig) {
    return Promise.reject(Object.assign(new Error('Electronic signature required'), {
      response: { data: { message: 'Electronic signature required. The change was not saved.' } },
    }));
  }
  config.headers[ESIGN_HEADER] = sig;
  return config;
});

// A 401 while we hold a token can mean the session was ended (signed out elsewhere,
// password reset). One look at /auth/me settles it: refused there, the login page opens.
let checking = null;
const checkStillSignedIn = () => {
  checking = checking || apiClient.get('/api/v1/auth/me').catch(() => {}).finally(() => { checking = null; });
};

// Handle 401 — only redirect to login when we truly have no valid session.
// 401 on a DATA endpoint while a token exists = Spring Security returning 401
// instead of 403 for insufficient permissions → don't logout, just reject.
apiClient.interceptors.response.use(
  (response) => {
    const sig = response.config?.headers?.[ESIGN_HEADER];
    if (sig) touchSignature(sig);
    return response;
  },
  async (error) => {
    const status = error.response?.status;
    const cfg = error.config;

    // Signature expired or not accepted: sign again once, then resend.
    if (status === 428 && error.response?.data?.code === 'ESIGN_REQUIRED' && cfg && !cfg._esignRetried) {
      clearSignature();
      cfg._esignRetried = true;
      if (cfg.headers) delete cfg.headers[ESIGN_HEADER];
      return apiClient(cfg);
    }
    if (cfg?.headers?.[ESIGN_HEADER]) touchSignature(cfg.headers[ESIGN_HEADER]);
    const url = error.config?.url || '';
    const hasToken = !!getToken();

    // Only hard-redirect on 401 if:
    //   • we have no token (genuinely unauthenticated), OR
    //   • it's an auth/me endpoint (token confirmed invalid by the server)
    if (status === 401) {
      // A refused sign-in stays on the login page, which shows the reason.
      if (!/\/auth\/(login|captcha)/.test(url) && (!hasToken || url.includes('/auth/me'))) {
        removeToken();
        window.location.href = ROUTES.LOGIN;
      }
      else if (!url.includes('/auth/')) checkStillSignedIn();
      // Otherwise: authenticated user hitting a locked endpoint → treat as 403, keep session
    }
    return Promise.reject(error);
  }
);

export default apiClient;
