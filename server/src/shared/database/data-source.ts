import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { databaseOptions } from './options';

try {
  process.loadEnvFile();
} catch {
  // Sem .env: as variáveis vêm do ambiente.
}

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL não está definida');

export default new DataSource(databaseOptions(url));
