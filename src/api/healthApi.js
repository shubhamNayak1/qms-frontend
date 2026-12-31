import apiClient from './axios';

// Readable before signing in: { name, products } of this installation.
// Plain fetch: a refusal here must not send anyone to the sign-in page.
export const getInstallationApi = async () => {
  const r = await fetch(`${apiClient.defaults.baseURL || ''}/api/v1/system/product`, { signal: AbortSignal.timeout?.(8000) });
  if (!r.ok) throw Object.assign(new Error('No answer about the products'), { response: r });
  return { data: await r.json() };
};

// Build + schema metadata. See
// SystemInfoController on the backend. Response:
//   { status, version, commit, buildTime, schemaVersion, database }
export const getHealthApi = () => apiClient.get('/api/v1/system/info');
