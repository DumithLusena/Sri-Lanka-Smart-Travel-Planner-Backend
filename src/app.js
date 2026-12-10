
'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const config = require('./config/env');
const db = require('./config/database');

const { apiLimiter } = require('./middleware/rateLimiters');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const destinationRoutes = require('./routes/destinationRoutes');
const savedRoutes = require('./routes/savedRoutes');
const tripRoutes = require('./routes/tripRoutes');
const itineraryRoutes = require('./routes/itineraryRoutes');
const expenseRoutes = require('./routes/expenseRoutes');
const aiRoutes = require('./routes/aiRoutes');
const syncRoutes = require('./routes/syncRoutes');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());

  app.use(cors({
    origin: config.corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  }));

  app.use(express.json({ limit: '1mb' }));

  if (!config.isTest) {
    app.use(morgan(config.isProduction ? 'combined' : 'dev'));
  }

  app.use('/api', apiLimiter);

  app.get('/api/health', async (_req, res) => {
    let database = 'up';

    try {
      await db.ping();
    } catch (_) {
      database = 'down';
    }

    return res.status(database === 'up' ? 200 : 503).json({
      success: database === 'up',
      data: {
        status: database === 'up' ? 'ok' : 'degraded',
        database,
        time: new Date().toISOString(),
      },
    });
  });

  app.use('/api', authRoutes);
  app.use('/api', userRoutes);
  app.use('/api', destinationRoutes);
  app.use('/api', savedRoutes);
  app.use('/api', tripRoutes);
  app.use('/api', itineraryRoutes);
  app.use('/api', expenseRoutes);
  app.use('/api', aiRoutes);
  app.use('/api', syncRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();

module.exports = app; 
module.exports.createApp = createApp;
