-- =============================================================================
--  Aprovisionamiento de Producción: Usuario de Mínimo Privilegio y Reglas
--  Motor: MariaDB >= 10.6 (Aiven / Railway / Clever Cloud / VPS)
--  Nota: Reemplace '<PASSWORD_APP_SECRETO>' y '<PASSWORD_BACKUP_SECRETO>'
--        mediante su gestor de secretos antes de ejecutar.
-- =============================================================================

CREATE DATABASE IF NOT EXISTS reservas_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 1. Usuario de aplicación con MÍNIMO PRIVILEGIO (solo DML sobre reservas_db)
--    - NO posee permisos DDL destructivos (DROP, ALTER, TRUNCATE)
--    - NO posee GRANT OPTION, SUPER ni FILE
--    - Limita conexiones concurrentes para evitar agotamiento del pool
CREATE USER IF NOT EXISTS 'reservas_app'@'%'
  IDENTIFIED BY '<PASSWORD_APP_SECRETO>'
  WITH MAX_USER_CONNECTIONS 20;

REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'reservas_app'@'%';

GRANT SELECT, INSERT, UPDATE, DELETE
  ON reservas_db.*
  TO 'reservas_app'@'%';

-- 2. Usuario de solo lectura exclusivo para respaldos programados (backups)
CREATE USER IF NOT EXISTS 'reservas_backup'@'%'
  IDENTIFIED BY '<PASSWORD_BACKUP_SECRETO>'
  WITH MAX_USER_CONNECTIONS 5;

REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'reservas_backup'@'%';

GRANT SELECT, SHOW VIEW, LOCK TABLES
  ON reservas_db.*
  TO 'reservas_backup'@'%';

FLUSH PRIVILEGES;

-- Verificación de privilegios asignados:
-- SHOW GRANTS FOR 'reservas_app'@'%';
-- SHOW GRANTS FOR 'reservas_backup'@'%';
