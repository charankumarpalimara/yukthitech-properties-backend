import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import connectDB from './config/db';
import errorHandler from './middleware/errorMiddleware';
import mainroute from './routes/mainroute';
import { renderPropertyOgPage } from './controller/website/propertyOg.controller';
import { setupSubscriptionJob } from './jobs/subscriptionCleanup';

void connectDB();

require('./jobs/cleanupExpiredBookings');

setupSubscriptionJob().catch((err: unknown) => {
  console.error(
    '[Jobs] Subscription queue setup failed (is Redis running?):',
    err instanceof Error ? err.message : String(err),
  );
});

const app = express();

app.set('query parser', 'extended');
app.use(express.static(path.join(__dirname, 'public')));
app.use(cors());
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

app.use('/api', mainroute);
app.get('/og/property/:slugOrId', renderPropertyOgPage);
app.get('/', (_req, res) => {
  res.send('API is running...');
});

app.use(errorHandler);

const PORT = Number(process.env.PORT) || 5001;

const server = app.listen(PORT, () => {
  console.log(`Server running in ${process.env.NODE_ENV ?? 'development'} mode on port ${PORT}`);
});

process.on('unhandledRejection', (err: unknown) => {
  console.error('Unhandled Rejection:', err instanceof Error ? err.message : String(err));
  if (err instanceof Error && err.stack) console.error(err.stack);
});

process.on('uncaughtException', (err: unknown) => {
  console.error('Uncaught Exception:', err instanceof Error ? err.message : String(err));
  if (err instanceof Error && err.stack) console.error(err.stack);
  server.close(() => process.exit(1));
});

export default app;
