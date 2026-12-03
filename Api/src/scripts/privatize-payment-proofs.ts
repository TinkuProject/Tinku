import { query, dbPool } from "../config/database.config";
import { firebaseBucket } from "../config/firebase-client.config";
import { StorageService } from "../services/storage.service";

async function run() {
  const apply = process.argv.includes("--apply");
  const [metadata] = await firebaseBucket.getMetadata();
  const [policy] = await firebaseBucket.iam.getPolicy();
  if (metadata.iamConfiguration?.uniformBucketLevelAccess?.enabled || policy.bindings?.some(binding =>
    binding.members?.some(member => member === "allUsers" || member === "allAuthenticatedUsers"))) {
    throw new Error("Bucket-level access must be reviewed before privatizing proofs. Per-file ACLs cannot override public bucket permissions.");
  }
  const paths = new Set<string>();
  const [files] = await firebaseBucket.getFiles({ prefix: "payment/" });
  for (const file of files) paths.add(file.name);
  const rows = await query<{ entity_id: string; url: string }>(
    "SELECT entity_id, url FROM media WHERE entity_type = 'payment'"
  );
  for (const row of rows.rows) paths.add(StorageService.assertEntityFile(row.url, "payment", row.entity_id));
  console.log(`${paths.size} payment proof objects. Mode: ${apply ? "apply" : "dry run"}.`);
  let completed = 0;
  for (const path of paths) {
    if (apply) await firebaseBucket.file(path).makePrivate();
    completed++;
  }
  console.log(`${completed} objects ${apply ? "privatized" : "reviewed"}. No database URLs were changed.`);
}

run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => dbPool.end());
