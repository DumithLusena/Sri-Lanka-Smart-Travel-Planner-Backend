'use strict';

Object.assign(process.env, {
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-chars',
  BCRYPT_SALT_ROUNDS: '4',
  DB_NAME: 'sl_travel_test',
  GEMINI_API_KEY: '',
  SMTP_USER: '',
  SMTP_PASSWORD: '',
  CLOUDINARY_CLOUD_NAME: '',
  CLOUDINARY_API_KEY: '',
  CLOUDINARY_API_SECRET: '',
});
