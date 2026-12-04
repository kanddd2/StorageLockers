import cors from 'cors';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { customersRouter } from './routes/customers.routes.js';
import { lockerTypesRouter } from './routes/locker-types.routes.js';
import { lockersRouter } from './routes/lockers.routes.js';
import { rentalsRouter } from './routes/rentals.routes.js';
import { swaggerDocument } from './swagger.js';

const app = express();
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const origins = (process.env.FRONTEND_URL ?? process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',').map((origin) => origin.trim()).filter(Boolean);

app.use(cors({ origin: origins, exposedHeaders: ['Location'] }));
app.use(express.json());

app.get('/', (req, res) => res.redirect('/api-docs/'));
app.get('/api-docs.json', (req, res) => res.json(swaggerDocument()));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(null, {
  swaggerOptions: { url: '/api-docs.json' },
}));

app.use('/api/locker-types', lockerTypesRouter);
app.use('/api/lockers', lockersRouter);
app.use('/api/customers', customersRouter);
app.use('/api/rentals', rentalsRouter);
app.use((req, res) => res.status(404).json({ error: 'Маршрут не найден' }));

app.listen(port, host, () => {
  console.log(`Swagger: http://${host}:${port}/api-docs/`);
});
