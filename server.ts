import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './src/server/routes/authRoutes';
import apiRoutes from './src/server/routes/apiRoutes';
import { BackendDb } from './src/server/db';
import { SupabaseManager } from './src/server/supabase/supabaseClient';
import { SUPABASE_MODULES_CATALOG } from './src/server/supabase/schema';
import { SupabaseSchemaInspector } from './src/server/supabase/schemaInspector';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = process.env.PORT || 3000;
  const isProduction = process.env.NODE_ENV === 'production';

  // Initialize and verify database on start
  BackendDb.load();

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Request logger for audit & debugging
  app.use((req, res, next) => {
    if (req.url.startsWith('/api/')) {
      console.log(`[API ${req.method}] ${req.url}`);
    }
    next();
  });

  // Mount Backend API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api', apiRoutes);

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'healthy',
      institution: 'Government Model Higher Secondary School, Silvarpatti',
      motto: 'அறிவால் உயர்வோம், ஆற்றலால் சாதிப்போம்',
      activeAcademicYear: '2026-27'
    });
  });

  // Supabase PostgreSQL Health & Connection check endpoint (Requirement #7)
  app.get('/api/health/supabase', async (req, res) => {
    try {
      const health = await SupabaseManager.checkHealth();
      const statusCode = health.status === 'connection_error' ? 503 : 200;
      res.status(statusCode).json(health);
    } catch (err: any) {
      res.status(500).json({
        status: 'connection_error',
        connected: false,
        institution: 'Government Model Higher Secondary School, Silvarpatti',
        error: err?.message || 'Error executing Supabase health check'
      });
    }
  });

  // Supabase Database Blueprint & Module Catalog (Requirement #10)
  app.get('/api/supabase/modules', (req, res) => {
    res.json({
      institution: 'Government Model Higher Secondary School, Silvarpatti',
      targetDatabase: 'Supabase PostgreSQL',
      modulesCount: SUPABASE_MODULES_CATALOG.length,
      modules: SUPABASE_MODULES_CATALOG
    });
  });

  // Supabase Real-Time Schema & Table Verification
  app.get('/api/supabase/schema-status', async (req, res) => {
    try {
      const report = await SupabaseSchemaInspector.verifySchema();
      res.json(report);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Error inspecting schema status' });
    }
  });

  // Raw PostgreSQL Migration Script for Reproducible Deployments
  app.get('/api/supabase/migration-sql', (req, res) => {
    try {
      const sql = SupabaseSchemaInspector.getMigrationSql();
      if (req.query.format === 'json') {
        res.json({
          migrationFile: '20260926000000_initial_school_schema.sql',
          tablesCount: SUPABASE_MODULES_CATALOG.length,
          sql
        });
      } else {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.send(sql);
      }
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Error loading migration SQL' });
    }
  });

  if (!isProduction) {
    // Development mode: Vite middleware
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    // Production mode: Serve dist folder
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(Number(port), '0.0.0.0', () => {
    console.log(`School Management Platform active on http://0.0.0.0:${port}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
