import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { Client } from "pg";
import { registerSchema } from "../src/validation/auth.validation";

dotenv.config({ quiet: true });

async function run() {
  const apply = process.argv.includes("--apply");
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (!["development", "test"].includes(process.env.NODE_ENV ?? "") ||
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
      !["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("Local demo data requires NODE_ENV=development/test and a loopback DATABASE_URL");
  }
  if (["", "/postgres", "/template0", "/template1"].includes(url.pathname)) {
    throw new Error("Select an application database for the local demo");
  }
  const db = new Client({ connectionString: url.toString(), connectionTimeoutMillis: 5000 });
  await db.connect();
  try {
    const pending = await db.query(
      `SELECT required.name FROM unnest($1::text[]) AS required(name)
       WHERE NOT EXISTS (SELECT 1 FROM schema_migrations m WHERE m.name = required.name)`,
      [["0032_atomic_entity_creation.sql", "0033_transport_route_order_integrity.sql",
        "0034_business_claim_review_comment.sql", "0035_finance_terms_and_lifecycle.sql",
        "0036_marketplace_order_condition.sql"]]
    );
    if (pending.rowCount) throw new Error("Apply npm run db:migrate before seeding local demo data");
    console.log(`Local database: ${url.hostname}:${url.port || "5432"}${url.pathname}`);
    console.log("Demo: accounts, wallets, businesses, products, warehouses, orders, events, tickets, tourism, transport and administration.");
    if (!apply) {
      console.log("Preview only. Set SEED_LOCAL_PASSWORD and run npm run seed:local -- --apply to load the data.");
      return;
    }
    // This dedicated local fixture accepts the same password rules as registration.
    // The existing, stricter seedUsers and production account cleanup stay separate.
    const password = registerSchema.shape.password.parse(process.env.SEED_LOCAL_PASSWORD);
    await db.query("BEGIN");
    try {
      await db.query("SELECT pg_advisory_xact_lock(hashtext('tinku_local_demo_v1'))");
      await db.query("SET LOCAL timezone = 'UTC'");
      // Transactional DDL: the trigger is restored on commit or rollback. Seed
      // notifications stay in-app and never enter the Firebase delivery queue.
      await db.query("ALTER TABLE notifications DISABLE TRIGGER trg_queue_notification_push");
      for (const [role, email, firstName, demoCi] of [
        ["partner", "partner@test.com", "Socio", "90000001"],
        ["admin", "admin@test.com", "Administración", "90000002"],
        ["user", "user@test.com", "Comprador", "90000003"],
        ["user", "applicant@tinku.local", "Solicitante", "90000004"],
      ] as const) {
        const existing = await db.query("SELECT id, password_hash FROM users WHERE email = $1", [email]);
        const oldHash: string | undefined = existing.rows[0]?.password_hash;
        const passwordHash = oldHash && await bcrypt.compare(password, oldHash)
          ? oldHash : await bcrypt.hash(password, 12);
        const username = email === "applicant@tinku.local" ? "demo_applicant" : role;
        await db.query(
          `INSERT INTO users(email, username, password_hash, role, status, email_verified,
             first_name, last_name, phone, address, location, ci)
           VALUES ($1,$2,$3,$4,'active',true,$5,'Demo','70000000','Cochabamba, Bolivia',
             ST_SetSRID(ST_MakePoint(-66.1570,-17.3939),4326)::geography,$6)
           ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash,
             email_verified = true, status = 'active',
             role = CASE WHEN EXCLUDED.email IN ('partner@test.com','admin@test.com')
               THEN EXCLUDED.role ELSE users.role END,
             first_name = COALESCE(NULLIF(users.first_name,''), EXCLUDED.first_name),
             last_name = COALESCE(NULLIF(users.last_name,''), EXCLUDED.last_name),
             phone = COALESCE(NULLIF(users.phone,''), EXCLUDED.phone),
             address = COALESCE(NULLIF(users.address,''), EXCLUDED.address),
             ci = COALESCE(NULLIF(users.ci,''), EXCLUDED.ci),
             location = COALESCE(users.location, EXCLUDED.location)`,
          [email, username, passwordHash, role, firstName, demoCi]
        );
      }
      await db.query(fs.readFileSync(path.join(__dirname, "../database/fixtures/local-demo.sql"), "utf8"));
      await db.query("ALTER TABLE notifications ENABLE TRIGGER trg_queue_notification_push");
      await db.query("COMMIT");
      console.log("Local demo data loaded. Existing demo progress was preserved; initial credit is issued once per account.");
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    }
    const summary = await db.query(`
      SELECT 'businesses' AS section, count(*)::int AS records FROM businesses WHERE name LIKE '[Demo]%'
      UNION ALL SELECT 'products', count(*)::int FROM products WHERE name LIKE '[Demo]%'
      UNION ALL SELECT 'events', count(*)::int FROM events WHERE name LIKE '[Demo]%'
      UNION ALL SELECT 'tourism', count(*)::int FROM tourist_places WHERE name LIKE '[Demo]%'
      UNION ALL SELECT 'warehouses', count(*)::int FROM warehouses WHERE name LIKE '[Demo]%'
      UNION ALL SELECT 'lines', count(*)::int FROM transport_lines WHERE name LIKE '[Demo]%'
      UNION ALL SELECT 'route_points', count(*)::int FROM transport_routes r JOIN transport_lines l
        ON l.id=r.transport_line_id WHERE l.name LIKE '[Demo]%'
      UNION ALL SELECT 'orders', count(*)::int FROM marketplace_orders WHERE request_hash LIKE 'local-demo:%'
    `);
    console.table(summary.rows);
  } finally {
    await db.end();
  }
}

run().catch(error => {
  console.error(error instanceof Error ? error.message : "Local demo seed failed");
  if (error && typeof error === "object" && "where" in error) console.error(error.where);
  process.exitCode = 1;
});
