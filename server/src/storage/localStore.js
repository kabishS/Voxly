import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { GridFSBucket, MongoClient } from 'mongodb';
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
  'emailOtps',
  'systemSettings',
  'superAdmins',
];

class MongoStore {
  constructor() {
    this.memoryMode = false;
    this.memoryFiles = new Map();
    this.cache = new Map();
    this.writeQueues = new Map();
    this.initialized = false;
    this.initPromise = null;
    this.client = null;
    this.db = null;
    this.bucket = null;
  }

  get storageMode() {
    return this.memoryMode ? 'memory-test' : 'mongodb';
  }

  enableMemoryMode() {
    this.memoryMode = true;
    this.memoryFiles = new Map();
    this.cache = new Map();
    this.writeQueues = new Map();
    this.initialized = false;
    this.initPromise = null;
    this.client = null;
    this.db = null;
    this.bucket = null;
  }

  _recordId(record) {
    const explicit =
      record?.id ||
      record?.userId ||
      record?.businessId ||
      record?.usageId ||
      record?.resetId ||
      record?.otpId ||
      record?.paymentId ||
      record?.planId ||
      record?.orderId ||
      record?.token;
    if (explicit) return String(explicit);
    return crypto.createHash('sha256').update(JSON.stringify(record)).digest('hex').slice(0, 24);
  }

  _assertConfigured() {
    if (!env.mongodbUri) {
      throw new Error(
        'MongoDB is not configured. Set MONGODB_URI in .env or Render Environment.'
      );
    }
  }

  async _mongoUpsert(collection, records) {
    if (!records || records.length === 0) return;
    const col = this.db.collection(collection);
    const ops = records.map((item) => {
      const id = this._recordId(item);
      const doc = structuredClone(item);
      delete doc._id;
      return {
        replaceOne: {
          filter: { _id: id },
          replacement: { ...doc, _id: id },
          upsert: true,
        },
      };
    });
    const chunkSize = 200;
    for (let i = 0; i < ops.length; i += chunkSize) {
      await col.bulkWrite(ops.slice(i, i + chunkSize), { ordered: false });
    }
  }

  async _mongoDeleteIds(collection, recordIds) {
    if (!recordIds || recordIds.length === 0) return;
    const col = this.db.collection(collection);
    await col.deleteMany({ _id: { $in: recordIds } });
  }

  async init() {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      for (const name of COLLECTIONS) {
        this.cache.set(name, []);
      }

      if (this.memoryMode) {
        this.initialized = true;
        return;
      }

      this._assertConfigured();
      if (!this.client) {
        this.client = new MongoClient(env.mongodbUri, {
          serverSelectionTimeoutMS: 12000,
        });
        await this.client.connect();
        this.db = this.client.db(env.mongodbDbName || 'kural');
        this.bucket = new GridFSBucket(this.db, { bucketName: 'kural_uploads' });
      }

      await Promise.all(
        COLLECTIONS.map(async (name) => {
          const docs = await this.db.collection(name).find({}).toArray();
          const cleaned = docs.map((doc) => {
            const copy = { ...doc };
            delete copy._id;
            return copy;
          });
          this.cache.set(name, cleaned);
        })
      );

      this.initialized = true;
    })();

    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  async _enqueue(collection, taskFn) {
    if (!COLLECTIONS.includes(collection)) {
      throw new Error(`Unknown collection: ${collection}`);
    }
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
    if (!COLLECTIONS.includes(collection)) {
      throw new Error(`Unknown collection: ${collection}`);
    }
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
      if (!this.memoryMode) {
        await this._mongoUpsert(collection, [cloned]);
      }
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
      if (!this.memoryMode) {
        await this._mongoUpsert(collection, cloned);
      }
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
      if (!this.memoryMode) {
        await this._mongoUpsert(collection, [updated]);
      }
      return structuredClone(updated);
    });
  }

  async updateMany(collection, predicate, updater) {
    return this._enqueue(collection, async () => {
      const list = this.cache.get(collection) || [];
      let count = 0;
      const changed = [];
      const next = list.map((item) => {
        if (!predicate(item)) return item;
        count += 1;
        const current = structuredClone(item);
        const updated = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
        changed.push(updated);
        return updated;
      });
      if (count > 0) {
        this.cache.set(collection, next);
        if (!this.memoryMode) {
          await this._mongoUpsert(collection, changed);
        }
      }
      return count;
    });
  }

  async deleteWhere(collection, predicate) {
    return this._enqueue(collection, async () => {
      const list = this.cache.get(collection) || [];
      const kept = [];
      const removedIds = [];
      for (const item of list) {
        if (predicate(item)) {
          removedIds.push(this._recordId(item));
        } else {
          kept.push(item);
        }
      }
      if (removedIds.length > 0) {
        this.cache.set(collection, kept);
        if (!this.memoryMode) {
          await this._mongoDeleteIds(collection, removedIds);
        }
      }
      return removedIds.length;
    });
  }

  _buildStorageKey(businessId, documentId, ext = 'bin') {
    const safeBiz = String(businessId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const safeDoc = String(documentId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const cleanExt = String(ext || 'bin').replace(/[^a-zA-Z0-9]/g, '') || 'bin';
    if (!safeBiz || !safeDoc) {
      throw new Error('Invalid storage key components');
    }
    return `${safeBiz}/${safeDoc}.${cleanExt}`;
  }

  async saveSourceBuffer(businessId, documentId, buffer, ext = 'bin') {
    await this.init();
    const storageKey = this._buildStorageKey(businessId, documentId, ext);
    if (this.memoryMode) {
      this.memoryFiles.set(storageKey, Buffer.from(buffer));
      return { storageKey, filePath: storageKey };
    }

    const existing = await this.bucket.find({ filename: storageKey }).toArray();
    await Promise.all(existing.map((f) => this.bucket.delete(f._id).catch(() => {})));

    await new Promise((resolve, reject) => {
      const uploadStream = this.bucket.openUploadStream(storageKey, {
        metadata: { businessId, documentId, ext },
      });
      uploadStream.on('finish', resolve);
      uploadStream.on('error', reject);
      Readable.from(Buffer.from(buffer)).pipe(uploadStream);
    });

    return { storageKey, filePath: storageKey };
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
    if (this.memoryMode) {
      const buf = this.memoryFiles.get(storageKey);
      if (!buf) throw new Error('Stored file not found');
      return buf;
    }

    const files = await this.bucket.find({ filename: storageKey }).toArray();
    if (!files.length) {
      throw new Error('Stored file not found in MongoDB GridFS');
    }

    const chunks = [];
    await new Promise((resolve, reject) => {
      const downloadStream = this.bucket.openDownloadStream(files[0]._id);
      downloadStream.on('data', (chunk) => chunks.push(chunk));
      downloadStream.on('end', resolve);
      downloadStream.on('error', reject);
    });
    return Buffer.concat(chunks);
  }

  async deletePdfFile(storageKey) {
    if (!storageKey) return;
    await this.init();
    const parts = String(storageKey).split('/').filter(Boolean);
    if (parts.length !== 2) return;
    if (this.memoryMode) {
      this.memoryFiles.delete(storageKey);
      return;
    }

    const files = await this.bucket.find({ filename: storageKey }).toArray();
    await Promise.all(files.map((f) => this.bucket.delete(f._id).catch(() => {})));
  }

  async deleteBusinessUploads(businessId) {
    await this.init();
    const docs = await this.find('documents', (d) => d.businessId === businessId);
    await Promise.all(docs.map((doc) => this.deletePdfFile(doc.storageKey)));
  }
}

export const localStore = new MongoStore();
export { MongoStore };
