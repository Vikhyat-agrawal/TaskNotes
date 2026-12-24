import 'dotenv/config';
export const config = {
  port: Number(process.env.PORT || 4000),
  client: process.env.CLIENT_URL || 'http://localhost:5173',
  mongo: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tasknote',
  secret: process.env.JWT_SECRET,
  production: process.env.NODE_ENV === 'production'
};
