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
  'systemSettings',
];

class SupabaseStore {
  constructor() {
    this.memoryMode = false;
    this.memoryFiles = new Map();
    this.cache = new Map();
    this.writeQueues = new Map();
    this.initialized = false;
  }

  get storageMode() {
    return this.memoryMode ? 'memory-test' : 'supabase';
  }

  enableMemoryMode() {
    this.memoryMode = true;
    this.memoryFiles = new Map();
    this.cache = new Map();
    this.writeQueues = new Map();
    this.initialized = false;
  }

  _recordId(record) {
    const explicit =
      record?.id ||
      record?.userId ||
      record?.businessId ||
      record?.usageId ||
      record?.resetId ||
      record?.paymentId ||
      record?.planId ||
      record?.orderId ||
      record?.token;
    if (explicit) return String(explicit);
    return crypto.createHash('sha256').update(JSON.stringify(record)).digest('hex').slice(0, 24);
  }

  _assertConfigured() {
    if (!env.supabaseUrl || !env.supabaseKey) {
      throw new Error(
        'Supabase is not configured. Set SUPABASE_URL and SUPABASE_KEY in .env or Render Environment.'
      );
    }
  }

  async _supabaseRequest(pathname, { method = 'GET', headers = {}, body, rawResponse = false } = {}) {
    this._assertConfigured();
    const url = `${env.supabaseUrl}${pathname}`;
    let lastErr;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(url, {
          method,
          headers: {
            apikey: env.supabaseKey,
            Authorization: `Bearer ${env.supabaseKey}`,
            ...headers,
          },
          body,
          signal: controller.signal,
        });

        if (rawResponse) return res;
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          throw new Error(`Supabase ${method} ${pathname} failed (${res.status}): ${text.slice(0, 220)}`);
        }
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          return res.json();
        }
        return null;
      } catch (err) {
        lastErr = err;
        const msg = String(err?.message || '');
        const isTransient =
          err?.name === 'AbortError' ||
          msg.includes('fetch failed') ||
          msg.includes('ECONNRESET') ||
          msg.includes('ETIMEDOUT');
        if (!isTransient || attempt === 2) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastErr;
  }

  async _supabaseUpsert(collection, records) {
    if (!records || records.length === 0) return;
    const chunkSize = 200;
    for (let i = 0; i < records.length; i += chunkSize) {
      const slice = records.slice(i, i + chunkSize).map((item) => ({
        collection,
        record_id: this._recordId(item),
        business_id: item?.businessId ? String(item.businessId) : null,
        data: item,
      }));
      await this._supabaseRequest('/rest/v1/voxly_records?on_conflict=collection,record_id', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(slice),
      });
    }
  }

  async _supabaseDeleteIds(collection, recordIds) {
    if (!recordIds || recordIds.length === 0) return;
    const chunkSize = 100;
    for (let i = 0; i < recordIds.length; i += chunkSize) {
      const slice = recordIds.slice(i, i + chunkSize);
      const inList = slice.map((id) => `"${String(id).replace(/"/g, '')}"`).join(',');
      await this._supabaseRequest(
        `/rest/v1/voxly_records?collection=eq.${encodeURIComponent(collection)}&record_id=in.(${encodeURIComponent(inList)})`,
        {
          method: 'DELETE',
          headers: { Prefer: 'return=minimal' },
        }
      );
    }
  }

  async init() {
    if (this.initialized) return;

    for (const name of COLLECTIONS) {
      this.cache.set(name, []);
    }

    if (this.memoryMode) {
      this.initialized = true;
      return;
    }

    this._assertConfigured();
    const pageSize = 1000;
    let offset = 0;
    while (true) {
      const rows = await this._supabaseRequest(
        `/rest/v1/voxly_records?select=collection,record_id,data&order=created_at.asc&limit=${pageSize}&offset=${offset}`
      );
      if (!Array.isArray(rows) || rows.length === 0) break;
      for (const row of rows) {
        if (COLLECTIONS.includes(row.collection) && row.data) {
          this.cache.get(row.collection).push(row.data);
        }
      }
      if (rows.length < pageSize) break;
      offset += pageSize;
    }

    this.initialized = true;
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
        await this._supabaseUpsert(collection, [cloned]);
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
        await this._supabaseUpsert(collection, cloned);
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
        await this._supabaseUpsert(collection, [updated]);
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
          await this._supabaseUpsert(collection, changed);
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
          await this._supabaseDeleteIds(collection, removedIds);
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

    await this._supabaseRequest(
      `/storage/v1/object/${encodeURIComponent(env.supabaseStorageBucket)}/${storageKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'x-upsert': 'true',
        },
        body: buffer,
      }
    );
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

    const res = await this._supabaseRequest(
      `/storage/v1/object/${encodeURIComponent(env.supabaseStorageBucket)}/${parts[0]}/${parts[1]}`,
      { method: 'GET', rawResponse: true }
    );
    if (!res.ok) {
      throw new Error(`Failed to read file from Supabase Storage (${res.status})`);
    }
    return Buffer.from(await res.arrayBuffer());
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

    await this._supabaseRequest(
      `/storage/v1/object/${encodeURIComponent(env.supabaseStorageBucket)}/${parts[0]}/${parts[1]}`,
      { method: 'DELETE', rawResponse: true }
    ).catch(() => {});
  }

  async deleteBusinessUploads(businessId) {
    await this.init();
    const docs = await this.find('documents', (d) => d.businessId === businessId);
    await Promise.all(docs.map((doc) => this.deletePdfFile(doc.storageKey)));
  }
}

export const localStore = new SupabaseStore();
export { SupabaseStore };
