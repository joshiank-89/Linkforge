const codePattern = /^[A-Za-z0-9_-]{3,32}$/;
const reservedCodes = new Set(['api', 'assets', 'favicon', 'index', 'robots']);

export function isAllowedCode(code) {
  return typeof code === 'string'
    && codePattern.test(code)
    && !reservedCodes.has(code.toLowerCase());
}

export function parseHttpUrl(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const input = value.trim();
  const authority = /^https?:\/\/([^/?#\\]+)/i.exec(input)?.[1];

  if (
    !authority || authority.includes('@') || input.length > 4096 || /[\u0000-\u001f\u007f\\]/.test(input)
  ) {
    return null;
  }

  try {
    return new URL(input);
  } catch {
    return null;
  }
}

export function parseOrigin(value) {
  const url = parseHttpUrl(value);
  if (!url || url.pathname !== '/' || url.search || url.hash) {
    return null;
  }

  return url.origin;
}
