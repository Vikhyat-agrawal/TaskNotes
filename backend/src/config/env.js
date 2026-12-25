import 'dotenv/config';
export const config = {
  port: Number(process.env.PORT || 4000),
  client: process.env.CLIENT_URL || 'http://localhost:5173',
  mongo: process.env.MONGODB_URI || (process.env.VERCEL ? undefined : 'mongodb://127.0.0.1:27017/tasknote'),
  secret: process.env.JWT_SECRET,
  vercel: process.env.VERCEL === '1',
  production: process.env.NODE_ENV === 'production' || process.env.VERCEL === '1'
};
