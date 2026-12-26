/**
 * Gives the demo companies the logos that ship in backend/assets/logos.
 *
 * `npm run seed` already sets them, but re-seeding deletes every job,
 * application, interview and chat. This script only fills in the logo, so an
 * existing database keeps all its data:
 *
 *   npm run logos
 *
 * It never overwrites a logo a recruiter actually uploaded.
 */
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const Company = require("../models/Company");

const LOGOS = {
  "Aurelius Tech Solutions": "/logos/aurelius-tech-solutions.svg",
  NimbusWorks: "/logos/nimbusworks.svg",
  "Crestline Software": "/logos/crestline-software.svg",
  "Meridian Analytics": "/logos/meridian-analytics.svg",
  "Vantage Marketing Group": "/logos/vantage-marketing-group.svg",
};

const run = async () => {
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is not set. Check backend/.env");
    process.exit(1);
  }

  // Fail loudly if a file is missing rather than pointing the database at a
  // logo that will 404 in the browser.
  const missing = Object.values(LOGOS).filter(
    (url) => !fs.existsSync(path.join(__dirname, "..", "assets", "logos", path.basename(url)))
  );
  if (missing.length) {
    console.error(`Missing logo file(s) in backend/assets/logos: ${missing.join(", ")}`);
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected. Applying demo company logos...\n");

  let updated = 0;
  let skipped = 0;
  for (const [name, logo] of Object.entries(LOGOS)) {
    // Only companies with no logo yet - a recruiter's own upload is left alone.
    const result = await Company.updateOne(
      { name, $or: [{ logo: "" }, { logo: { $exists: false } }, { logo: null }] },
      { logo }
    );
    if (result.modifiedCount) {
      console.log(`  set   ${name} -> ${logo}`);
      updated += 1;
    } else {
      const exists = await Company.exists({ name });
      console.log(`  skip  ${name} ${exists ? "(already has a logo)" : "(not in this database)"}`);
      skipped += 1;
    }
  }

  console.log(`\nDone. ${updated} updated, ${skipped} skipped.`);
  await mongoose.disconnect();
};

run().catch(async (err) => {
  console.error("Failed:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
