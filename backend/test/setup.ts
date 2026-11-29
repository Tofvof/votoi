process.env.NODE_ENV = 'test';
process.env.PORT = '4000';
process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:5432/test?schema=public';
process.env.JWT_ACCESS_SECRET = 'test-secret-with-more-than-thirty-two-characters';
process.env.JWT_ACCESS_TTL = '15m';
process.env.REFRESH_TOKEN_DAYS = '30';
process.env.FRONTEND_ORIGIN = 'http://localhost:3000';
process.env.COOKIE_SECURE = 'false';
