import dotenv from "dotenv";
import { Pool, PoolClient, QueryResult, types, defaults } from "pg";
import { UserRole } from "../constants/enums.constants";
import { AsyncLocalStorage } from "node:async_hooks";

export type QueryResultRow = { [column: string]: any; };

dotenv.config();

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("Missing DATABASE_URL in .env");
}

types.setTypeParser(20, (value) => Number(value)); // int8 / bigserial
types.setTypeParser(1700, (value) => Number(value)); // numeric / decimal
defaults.parseInputDatesAsUTC = true;
types.setTypeParser(1114, value => new Date(`${value.replace(" ", "T")}Z`));

export const dbPool = new Pool({
  connectionString,
  options: "-c timezone=UTC",
  max: Number(process.env.DB_POOL_MAX ?? 20),
  idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT_MS ?? 30_000),
  connectionTimeoutMillis: Number(
    process.env.DB_CONNECTION_TIMEOUT_MS ?? 10_000
  ),
  statement_timeout: Number(process.env.DB_STATEMENT_TIMEOUT_MS ?? 30_000),
});

export type DbContext = {
  userId?: string;
  role?: UserRole;
};

type Transaction = {
  client: PoolClient;
  pending: Promise<unknown>;
  failure?: unknown;
};
const transactions = new AsyncLocalStorage<Transaction>();

// All DAOs and RPCs in this async scope share the same connection and commit.
export async function withTransaction<T>(work: () => Promise<T>): Promise<T> {
  if (transactions.getStore()) return work();
  const client = await dbPool.connect();
  const transaction: Transaction = { client, pending: Promise.resolve() };
  try {
    await client.query("BEGIN");
    const result = await transactions.run(transaction, work);
    await transaction.pending;
    if (transaction.failure) throw transaction.failure;
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await transaction.pending.catch(() => undefined);
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function query<T extends QueryResultRow = any>(
  text: string,
  values: unknown[] = [],
  context?: DbContext
): Promise<QueryResult<T>> {
  const transaction = transactions.getStore();
  if (transaction) {
    // Serialize context changes with their query, including Promise.all callers.
    const operation = transaction.pending.then(async () => {
      if (transaction.failure) throw transaction.failure;
      await setDbContext(transaction.client, context ?? {});
      return transaction.client.query<T>(text, values);
    });
    transaction.pending = operation.catch(error => {
      transaction.failure = error;
    });
    return operation;
  }
  const client = await dbPool.connect();

  try {
    if (!context?.userId && !context?.role) {
      return await client.query<T>(text, values);
    }

    await client.query("BEGIN");
    await setDbContext(client, context);
    const result = await client.query<T>(text, values);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    if (context?.userId || context?.role) {
      await client.query("ROLLBACK").catch(() => undefined);
    }
    throw error;
  } finally {
    client.release();
  }
}

async function setDbContext(client: PoolClient, context: DbContext) {
  await client.query(
    "SELECT set_config('app.user_id', $1, true), set_config('app.user_role', $2, true)",
    [context.userId ?? "", context.role ?? ""]
  );
}
