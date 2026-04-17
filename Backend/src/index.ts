import express from 'express';
import { createServer } from 'http';
import { setupSwagger } from './config/swagger';
import * as dotenv from 'dotenv';
import { AppDataSource } from './config/data-source';
import AppRoute from './apis/index';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { initSocketServer } from '@/common/realtime/socketServer';

dotenv.config();

const app = express();
app.use(express.json());
const PORT = Number(process.env.PORT);
const FRONTEND_ORIGIN = process.env.FRONTEND_URL || 'http://localhost:5173';

app.use(
  cors({
    origin: FRONTEND_ORIGIN,
    credentials: true,
  })
);
app.use(cookieParser());
app.use('', AppRoute);
const httpServer = createServer(app);

initSocketServer(httpServer);

AppDataSource.initialize()
  .then(() => {
    console.log('Data Source has been initialized');
  })
  .catch((err) => {
    console.log('Error during Data Source initialization', err);
  });

setupSwagger(app);

httpServer.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
