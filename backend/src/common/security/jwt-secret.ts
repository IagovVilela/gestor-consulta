export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret === 'your-secret-key' || secret.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'JWT_SECRET must be set to a strong value (>=32 chars) in production',
      );
    }
    // Dev-only fallback — never use in production
    return secret && secret.length >= 16
      ? secret
      : 'dev-only-insecure-secret-change-me-32b';
  }
  return secret;
}
