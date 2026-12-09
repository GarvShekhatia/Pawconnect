export function getApiOrigin() {
  const apiBase = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api/v1';
  if (/^https?:\/\//i.test(apiBase)) {
    try {
      return new URL(apiBase).origin;
    } catch {
      return '';
    }
  }
  return '';
}

export function resolveMediaUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const origin = getApiOrigin();

  // Rewrite legacy MinIO direct URLs (e.g. http://localhost:9000/pawconnect-media/animals/...)
  const minioMatch = trimmed.match(/^(?:https?:\/\/[^/]+)?\/pawconnect-media\/(.+)$/i);
  if (minioMatch?.[1]) {
    const path = `/api/v1/media/${minioMatch[1].replace(/^\/+/, '')}`;
    return origin ? `${origin}${path}` : path;
  }

  if (trimmed.startsWith('/api/v1/media/')) {
    return origin ? `${origin}${trimmed}` : trimmed;
  }

  return trimmed;
}
