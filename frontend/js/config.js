/**
 * Kakeibo Configuration
 * 本番値は gitignore 対象の config.local.js（または deploy 時に .env.local から生成）
 */
const CONFIG = {
  // Cognito
  COGNITO_REGION: "<YOUR_COGNITO_REGION>",
  COGNITO_USER_POOL_ID: "<YOUR_COGNITO_USER_POOL_ID>",
  COGNITO_CLIENT_ID: "<YOUR_COGNITO_CLIENT_ID>",
  COGNITO_DOMAIN: "<YOUR_COGNITO_DOMAIN>",

  // API Gateway
  API_BASE_URL: "<YOUR_API_BASE_URL>",

  // CloudFront
  APP_URL: "<YOUR_APP_URL>",
};

if (typeof CONFIG_LOCAL !== "undefined") {
  Object.assign(CONFIG, CONFIG_LOCAL);
}
