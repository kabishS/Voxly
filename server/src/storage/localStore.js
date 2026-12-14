import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';

const COLLECTIONS = [
  'users',
  'businesses',
  'agents',
  'documents',
  'chunks',
  'sessions',
  'usage',
  'payments',
  'customPlans',
  'pricingRates',
  'inquiries',
  'passwordResets',
];

class LocalStore {
  constructor(baseDir = env.storageDir) {
    this.setBaseDir(baseDir);
    this.cache = new Map();
    this.writeQueues = new Map();
    this.initialized = false;
  }

  setBaseDir(baseDir) {
    this.baseDir = path.resolve(baseDir);
    this.dbDir = path.join(this.baseDir, 'db');
    this.uploadsDir = path.join(this.baseDir, 'uploads');
    this.cache = new Map();
    this.writeQueues = new Map();
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return;
    await fs.mkdir(this.dbDir, { recursive: true });
    await fs.mkdir(this.uploadsDir, { recursive: true });

    for (const name of COLLECTIONS) {
      const filePath = this._collectionPath(name);
      try {
        const raw = await fs.readFile(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        this.cache.set(name, Array.isArray(parsed) ? parsed : []);
      } catch (err) {
        if (err.code === 'ENOENT') {
          this.cache.set(name, []);
          await this._atomicWriteJson(filePath, []);
        } else {
          throw new Error(`Failed to load local collection "${name}": ${err.message}`);
        }
      }
    }

    this.initialized = true;
  }

  _collectionPath(name) {
    if (!COLLECTIONS.includes(name)) {
      throw new Error(`Unknown collection: ${name}`);
    }
    return path.join(this.dbDir, `${name}.json`);
  }

  async _atomicWriteJson(filePath, data) {
    const tmpPath = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
    const payload = JSON.stringify(data, null, 2);
    const retryDelaysMs = [25, 50, 100, 150, 200, 300];
    const isTransientLock = (err) =>
      err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES');

    await fs.writeFile(tmpPath, payload, 'utf8');
    try {
      for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
        try {
          await fs.rename(tmpPath, filePath);
          return;
        } catch (err) {
          if (!isTransientLock(err)) throw err;
          if (attempt < retryDelaysMs.length) {
            await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
          } else {
            // OneDrive / AV scanners on Windows can briefly hold a handle on the target file during rename;
            // fall back to direct overwrite so writes do not fail.
            await fs.writeFile(filePath, payload, 'utf8');
            return;
          }
        }
      }
    } finally {
      await fs.unlink(tmpPath).catch(() => {});
    }
  }

  async _enqueue(collection, taskFn) {
    await this.init();
    const prev = this.writeQueues.get(collection) || Promise.resolve();
    const next = prev.then(taskFn, taskFn);
    this.writeQueues.set(
      collection,
      next.catch(() => {})
    );
    return next;
  }

  async readAll(collection) {
    await this.init();
    const items = this.cache.get(collection) || [];
    return structuredClone(items);
  }

  async find(collection, predicate) {
    const items = await this.readAll(collection);
    return items.filter(predicate);
  }

  async findOne(collection, predicate) {
    const items = await this.readAll(collection);
    return items.find(predicate) || null;
  }

  async insert(collection, record) {
    return this._enqueue(collection, async () => {
      const list = this.cache.get(collection) || [];
      const cloned = structuredClone(record);
      list.push(cloned);
      this.cache.set(collection, list);
      await this._atomicWriteJson(this._collectionPath(collection), list);
      return structuredClone(cloned);
    });
  }

  async insertMany(collection, records) {
    if (!records || records.length === 0) return [];
    return this._enqueue(collection, async () => {
      const list = this.cache.get(collection) || [];
      const cloned = records.map((r) => structuredClone(r));
      list.push(...cloned);
      this.cache.set(collection, list);
      await this._atomicWriteJson(this._collectionPath(collection), list);
      return cloned.map((r) => structuredClone(r));
    });
  }

  async updateOne(collection, predicate, updater) {
    return this._enqueue(collection, async () => {
      const list = this.cache.get(collection) || [];
      const idx = list.findIndex(predicate);
      if (idx === -1) return null;
      const current = structuredClone(list[idx]);
      const updated = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
      list[idx] = updated;
      this.cache.set(collection, list);
      await this._atomicWriteJson(this._collectionPath(collection), list);
      return structuredClone(updated);
    });
  }

  async updateMany(collection, predicate, updater) {
    return this._enqueue(collection, async () => {
      const list = this.cache.get(collection) || [];
      let count = 0;
      const next = list.map((item) => {
        if (!predicate(item)) return item;
        count += 1;
        const current = structuredClone(item);
        return typeof updater === 'function' ? updater(current) : { ...current, ...updater };
      });
      if (count > 0) {
        this.cache.set(collection, next);
        await this._atomicWriteJson(this._collectionPath(collection), next);
      }
      return count;
    });
  }

  async deleteWhere(collection, predicate) {
    return this._enqueue(collection, async () => {
      const list = this.cache.get(collection) || [];
      const kept = [];
      let removed = 0;
      for (const item of list) {
        if (predicate(item)) {
          removed += 1;
        } else {
          kept.push(item);
        }
      }
      if (removed > 0) {
        this.cache.set(collection, kept);
        await this._atomicWriteJson(this._collectionPath(collection), kept);
      }
      return removed;
    });
  }

  _resolveSafeUploadPath(businessId, fileName) {
    const safeBiz = String(businessId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const safeFile = path.basename(String(fileName || ''));
    if (!safeBiz || !safeFile) {
      throw new Error('Invalid storage path components');
    }
    const targetDir = path.resolve(this.uploadsDir, safeBiz);
    const targetFile = path.resolve(targetDir, safeFile);
    if (!targetFile.startsWith(this.uploadsDir + path.sep)) {
      throw new Error('Unsafe storage path rejected');
    }
    return { targetDir, targetFile, storageKey: path.posix.join(safeBiz, safeFile) };
  }

  async saveSourceBuffer(businessId, documentId, buffer, ext = 'bin') {
    await this.init();
    const cleanExt = String(ext || 'bin').replace(/[^a-zA-Z0-9]/g, '') || 'bin';
    const fileName = `${documentId}.${cleanExt}`;
    const { targetDir, targetFile, storageKey } = this._resolveSafeUploadPath(businessId, fileName);
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(targetFile, buffer);
    return { storageKey, filePath: targetFile };
  }

  async savePdfBuffer(businessId, documentId, buffer) {
    return this.saveSourceBuffer(businessId, documentId, buffer, 'pdf');
  }

  async readPdfBuffer(storageKey) {
    await this.init();
    const parts = String(storageKey || '').split('/').filter(Boolean);
    if (parts.length !== 2) {
      throw new Error('Invalid storage key');
    }
    const { targetFile } = this._resolveSafeUploadPath(parts[0], parts[1]);
    return fs.readFile(targetFile);
  }

  async deletePdfFile(storageKey) {
    if (!storageKey) return;
    await this.init();
    const parts = String(storageKey).split('/').filter(Boolean);
    if (parts.length !== 2) return;
    const { targetFile } = this._resolveSafeUploadPath(parts[0], parts[1]);
    await fs.rm(targetFile, { force: true });
  }

  async deleteBusinessUploads(businessId) {
    await this.init();
    const safeBiz = String(businessId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeBiz) return;
    const targetDir = path.resolve(this.uploadsDir, safeBiz);
    if (targetDir.startsWith(this.uploadsDir + path.sep)) {
      await fs.rm(targetDir, { recursive: true, force: true });
    }
  }
}

export const localStore = new LocalStore();
export { LocalStore };
