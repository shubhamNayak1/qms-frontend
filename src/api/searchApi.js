import apiClient from './axios';

/**
 * Block #28 — Cmd/Ctrl-K global search.
 * The kinds param is an array of CAPA / DEVIATION / INCIDENT / DOC;
 * axios encodes it as repeated `kinds=…` query params, which Spring
 * unpacks into Set<String>.
 */
export const globalSearchApi = (q, kinds) =>
  apiClient.get('/api/v1/search', { params: { q, kinds } });
