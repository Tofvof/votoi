if (!process.env.TEST_DATABASE_URL) {
  throw new Error('Set TEST_DATABASE_URL to a disposable PostgreSQL database before running integration tests.');
}

process.env.NODE_ENV = 'test';
process.env.PORT = '4000';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_ACCESS_SECRET = 'integration-test-secret-with-at-least-thirty-two-characters';
process.env.JWT_ACCESS_TTL = '15m';
process.env.REFRESH_TOKEN_DAYS = '30';
process.env.FRONTEND_ORIGIN = 'http://localhost:3000';
process.env.COOKIE_SECURE = 'false';
process.env.EMAIL_PROVIDER_API_KEY = '';
process.env.EMAIL_FROM = '';
process.env.OPENAI_API_KEY = '';
