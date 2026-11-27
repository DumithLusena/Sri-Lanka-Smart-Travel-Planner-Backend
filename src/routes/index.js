'use strict';

const { Router } = require('express');
const db = require('../config/database');
const router = Router();

router.get('/health', async (_req, res) => {
  let database = 'up';
  try {
    await db.ping();
  } catch (_) {
    database = 'down';
  }
  res.status(database === 'up' ? 200 : 503).json({
    success: database === 'up',
    data: { status: database === 'up' ? 'ok' : 'degraded', database, time: new Date().toISOString() },
  });
});

module.exports = router;