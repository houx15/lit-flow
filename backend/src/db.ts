// MongoDB Data API Client for Cloudflare Workers
// Uses HTTP-based Data API instead of MongoDB driver (serverless-friendly)

export interface MongoDBConfig {
  apiUrl: string;
  apiKey: string;
  dataSource: string;
  database: string;
}

export interface FindOptions {
  filter?: Record<string, any>;
  projection?: Record<string, any>;
  sort?: Record<string, any>;
  limit?: number;
  skip?: number;
}

export interface UpdateOptions {
  filter: Record<string, any>;
  update: Record<string, any>;
  upsert?: boolean;
}

export interface DeleteOptions {
  filter: Record<string, any>;
}

export class MongoDBClient {
  private config: MongoDBConfig;

  constructor(config: MongoDBConfig) {
    this.config = config;
  }

  private async request(action: string, collection: string, body: any) {
    const response = await fetch(`${this.config.apiUrl}/action/${action}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': this.config.apiKey,
      },
      body: JSON.stringify({
        dataSource: this.config.dataSource,
        database: this.config.database,
        collection,
        ...body,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`MongoDB API Error: ${response.status} - ${error}`);
    }

    return await response.json();
  }

  async findOne<T>(collection: string, filter: Record<string, any>): Promise<T | null> {
    const result = await this.request('findOne', collection, { filter });
    return result.document || null;
  }

  async find<T>(collection: string, options: FindOptions = {}): Promise<T[]> {
    const result = await this.request('find', collection, options);
    return result.documents || [];
  }

  async insertOne<T>(collection: string, document: T): Promise<string> {
    const result = await this.request('insertOne', collection, { document });
    return result.insertedId;
  }

  async insertMany<T>(collection: string, documents: T[]): Promise<string[]> {
    if (documents.length === 0) return [];
    const result = await this.request('insertMany', collection, { documents });
    return result.insertedIds || [];
  }

  async updateOne(collection: string, options: UpdateOptions): Promise<number> {
    const result = await this.request('updateOne', collection, options);
    return result.modifiedCount || 0;
  }

  async updateMany(collection: string, options: UpdateOptions): Promise<number> {
    const result = await this.request('updateMany', collection, options);
    return result.modifiedCount || 0;
  }

  async deleteOne(collection: string, filter: Record<string, any>): Promise<number> {
    const result = await this.request('deleteOne', collection, { filter });
    return result.deletedCount || 0;
  }

  async deleteMany(collection: string, filter: Record<string, any>): Promise<number> {
    const result = await this.request('deleteMany', collection, { filter });
    return result.deletedCount || 0;
  }

  async aggregate<T>(collection: string, pipeline: any[]): Promise<T[]> {
    const result = await this.request('aggregate', collection, { pipeline });
    return result.documents || [];
  }
}

// Helper to generate new ObjectId-like string (for client-side ID generation)
export function generateId(): string {
  const timestamp = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  const random = Array.from({ length: 16 }, () =>
    Math.floor(Math.random() * 16).toString(16)
  ).join('');
  return timestamp + random;
}

// Helper to get current ISO timestamp
export function getCurrentTimestamp(): string {
  return new Date().toISOString();
}
