export function normalizeBaseUrl(value = '') {
  return String(value ?? '').trim().replace(/\/+$/, '');
}

export function normalizePath(pathname = '') {
  const value = String(pathname ?? '').trim();
  return value.replace(/^\/+/, '').replace(/\/+$/, '');
}

export function resolveApiUrl(pathname = '', baseUrl = '') {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const cleanPath = normalizePath(pathname);
  if (!cleanBase) {
    return cleanPath ? `/${cleanPath}` : '/';
  }
  return cleanPath ? `${cleanBase}/${cleanPath}` : cleanBase;
}

export function buildPiConfig({ host = '', port = '', defaultBaseUrl = 'https://vsit.tail13799b.ts.net' } = {}) {
  const piHost = String(host ?? '').trim();
  const piPort = String(port ?? '').trim();

  let baseUrl = defaultBaseUrl;
  if (piHost) {
    const cleanHost = piHost.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const httpScheme = /^https:\/\//i.test(piHost) ? 'https' : (piPort ? 'http' : 'https');
    const portSuffix = piPort && !cleanHost.includes(':') ? `:${piPort}` : '';
    baseUrl = `${httpScheme}://${cleanHost}${portSuffix}`;
  }

  const wsUrl = baseUrl
    ? `${baseUrl.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://')}/ws`
    : '';

  return {
    host: piHost,
    port: piPort,
    baseUrl,
    wsUrl,
    streamUrl: baseUrl ? `${baseUrl}/stream` : '',
    snapshotUrl: baseUrl ? `${baseUrl}/snapshot` : '',
  };
}
