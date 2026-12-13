-- Inicialización idempotente de extensiones estándar para PostgreSQL 16
-- Sistema de Gestión Clínica Ambulatoria (Perú)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "citext";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

ALTER DATABASE CURRENT SET timezone TO 'America/Lima';
