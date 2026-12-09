import { PrismaClient } from '@prisma/client/wasm';
import { PrismaD1 } from '@prisma/adapter-d1';
import { env } from 'cloudflare:workers';

const D1_BATCH_PAGE_SIZE = 45;

function getCurrentD1() {
  const db = (env as unknown as { DB?: any })?.DB;
  if (!db) {
    throw new Error('Cloudflare D1 binding (env.DB) is unavailable.');
  }
  return db;
}

const liveD1Proxy = {
  prepare(sql: string) {
    return getCurrentD1().prepare(sql);
  },
  batch(statements: unknown[]) {
    return getCurrentD1().batch(statements);
  },
  exec(sql: string) {
    return getCurrentD1().exec(sql);
  },
  dump() {
    return getCurrentD1().dump();
  },
};

function hasNestedRelationSelect(select: unknown): boolean {
  if (!select || typeof select !== 'object') return false;
  return Object.values(select as Record<string, unknown>).some(
    (val) => val !== null && typeof val === 'object'
  );
}

let cachedClient: PrismaClient | null = null;

function getPrismaClient(): PrismaClient {
  if (cachedClient) return cachedClient;

  const base = new PrismaClient({
    adapter: new PrismaD1(liveD1Proxy as any),
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

  // Paginate unbounded findMany queries that eagerly load relations so Prisma's
  // IN (...) child queries never exceed Cloudflare D1's 100 bind-variable limit.
  const extended = base.$extends({
    query: {
      $allModels: {
        async findMany({ model, args, query }) {
          const a = (args ?? {}) as Record<string, any>;
          const hasRelations = Boolean(a.include) || hasNestedRelationSelect(a.select);
          const hasExplicitWindow =
            a.take !== undefined ||
            a.skip !== undefined ||
            a.cursor !== undefined ||
            a.distinct !== undefined;

          if (!hasRelations || hasExplicitWindow) {
            return query(args);
          }

          const results: any[] = [];
          let skip = 0;
          const fallbackOrder = model === 'SystemSetting' ? undefined : { id: 'asc' };

          while (true) {
            const page = (await query({
              ...a,
              orderBy: a.orderBy ?? fallbackOrder,
              take: D1_BATCH_PAGE_SIZE,
              skip,
            } as any)) as any[];

            results.push(...page);
            if (page.length < D1_BATCH_PAGE_SIZE) {
              break;
            }
            skip += D1_BATCH_PAGE_SIZE;
          }

          return results;
        },
      },
    },
  });

  cachedClient = extended as unknown as PrismaClient;
  return cachedClient;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
