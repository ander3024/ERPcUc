import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../utils/logger';

const execAsync = promisify(exec);
const BACKUP_DIR = path.join(process.cwd(), 'backups');

export interface BackupInfo {
  filename: string;
  size: number;
  sizeFormatted: string;
  date: Date;
  type: 'manual' | 'auto';
}

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function formatSize(bytes: number): string {
  if (bytes > 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

export async function crearBackup(tipo: 'manual' | 'auto' = 'manual'): Promise<BackupInfo> {
  ensureBackupDir();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `erp_backup_${tipo}_${timestamp}.sql.gz`;
  const filepath = path.join(BACKUP_DIR, filename);

  const dbUrl = process.env.DATABASE_URL || 'postgresql://erp_user:erp_password@postgres:5432/erp_db';
  await execAsync(`pg_dump "${dbUrl}" 2>/dev/null | gzip > "${filepath}"`, { timeout: 120000 });

  const stats = fs.statSync(filepath);
  if (stats.size < 100) {
    fs.unlinkSync(filepath);
    throw new Error('Backup failed - file too small, pg_dump may not be available');
  }

  logger.info(`[Backup] Created: ${filename} (${formatSize(stats.size)})`);
  cleanOldBackups();

  return { filename, size: stats.size, sizeFormatted: formatSize(stats.size), date: new Date(), type: tipo };
}

export function listarBackups(): BackupInfo[] {
  ensureBackupDir();
  return fs.readdirSync(BACKUP_DIR)
    .filter(f => f.startsWith('erp_backup_') && f.endsWith('.sql.gz'))
    .map(filename => {
      const stats = fs.statSync(path.join(BACKUP_DIR, filename));
      return {
        filename,
        size: stats.size,
        sizeFormatted: formatSize(stats.size),
        date: stats.mtime,
        type: (filename.includes('_auto_') ? 'auto' : 'manual') as 'manual' | 'auto',
      };
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}

export function getBackupPath(filename: string): string | null {
  const safe = path.basename(filename);
  if (safe !== filename || safe.includes('..')) return null;
  const filepath = path.join(BACKUP_DIR, safe);
  if (!fs.existsSync(filepath)) return null;
  return filepath;
}

export function eliminarBackup(filename: string): boolean {
  const filepath = getBackupPath(filename);
  if (!filepath) return false;
  fs.unlinkSync(filepath);
  logger.info(`[Backup] Deleted: ${filename}`);
  return true;
}

function cleanOldBackups() {
  const autos = listarBackups().filter(b => b.type === 'auto');
  for (const old of autos.slice(10)) {
    eliminarBackup(old.filename);
  }
}
