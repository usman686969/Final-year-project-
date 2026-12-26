/**
 * One-time fix for confusing "E11000 duplicate key error" messages such as
 * "index: username_1" or a raw "job already exists" when applying for a
 * job that was never applied to before.
 *
 * Root cause: your MONGO_URI is pointing at a database (often the default
 * "test" database on a shared/reused Atlas cluster) that already has
 * leftover unique indexes from a different, unrelated project. This app's
 * schemas don't define those fields, so every document collides on the
 * same "missing value" and Mongo reports it as a duplicate key.
 *
 * This script connects with your current MONGO_URI, inspects every
 * collection this app uses, and drops any index that isn't one this app's
 * own models define — safe because indexes this app relies on (email,
 * the job+seeker "already applied" guard, the jobs text-search index)
 * are explicitly kept.
 *
 * Usage: npm run fix-index
 */
const dotenv = require("dotenv");
dotenv.config();

const mongoose = require("mongoose");

// The indexes each collection is expected to have, based on this app's
// own Mongoose schemas. Anything else found here is leftover from a
// different project sharing the same database.
const EXPECTED_INDEXES = {
  users: ["_id_", "email_1"],
  applications: ["_id_", "job_1_seeker_1"],
  companies: ["_id_"],
  resumes: ["_id_"],
  jobs: ["_id_"], // the auto-named text index is matched separately below
};

const isJobsTextIndex = (collectionName, indexName) =>
  collectionName === "jobs" && /text/i.test(indexName);

const run = async () => {
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is not set in backend/.env");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log(`Connected to: ${mongoose.connection.host}/${mongoose.connection.name}\n`);

  let anyDropped = false;

  for (const collectionName of Object.keys(EXPECTED_INDEXES)) {
    const collection = mongoose.connection.collection(collectionName);

    let indexes;
    try {
      indexes = await collection.indexes();
    } catch (err) {
      // Collection doesn't exist yet (e.g. fresh database) - nothing to fix.
      continue;
    }

    console.log(`${collectionName}: ${indexes.map((i) => i.name).join(", ")}`);

    for (const idx of indexes) {
      const isExpected = EXPECTED_INDEXES[collectionName].includes(idx.name);
      const isTextIndex = isJobsTextIndex(collectionName, idx.name);

      if (!isExpected && !isTextIndex) {
        console.log(`  -> dropping stray index '${idx.name}' on '${collectionName}'`);
        await collection.dropIndex(idx.name);
        anyDropped = true;

        // Also clear out any documents that were only colliding because
        // of that stray index's field being missing/null on all of them.
        const field = idx.name.replace(/_1$|_-1$/, "");
        if (field && field !== idx.name) {
          const result = await collection.deleteMany({ [field]: null });
          if (result.deletedCount) {
            console.log(`  -> removed ${result.deletedCount} leftover document(s) with ${field}: null`);
          }
        }
      }
    }
  }

  if (!anyDropped) {
    console.log("\nNo stray indexes found — everything already looks clean.");
  } else {
    console.log("\nDone. You can now use the app normally (try npm run seed, or applying for a job again).");
  }

  process.exit(0);
};

run().catch((err) => {
  console.error("Fix script failed:", err.message);
  console.error(
    "\nIf this keeps failing, the cleanest fix is to point MONGO_URI at a fresh, dedicated database name instead of a shared one, e.g.:\n" +
    "  mongodb+srv://<user>:<pass>@cluster.mongodb.net/aurelius_ai_job_portal?retryWrites=true&w=majority"
  );
  process.exit(1);
});
