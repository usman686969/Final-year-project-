const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB connected: ${conn.connection.host}`);

    // One-time migration for email verification: accounts that existed
    // before the feature have no emailVerified field - treat them as
    // verified so nobody already using the app gets locked out. Uses the
    // raw collection so Mongoose's default (false) isn't applied to the filter.
    const migrated = await conn.connection
      .collection("users")
      .updateMany({ emailVerified: { $exists: false } }, { $set: { emailVerified: true } });
    if (migrated.modifiedCount) {
      console.log(`Marked ${migrated.modifiedCount} existing account(s) as email-verified.`);
    }
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);

    const uri = process.env.MONGO_URI || "";
    const isLocal = /127\.0\.0\.1|localhost/i.test(uri) || /127\.0\.0\.1|localhost/i.test(error.message);

    if (isLocal && /ECONNREFUSED/i.test(error.message)) {
      // The app is pointed at a MongoDB on THIS computer, but nothing is
      // listening there - the Atlas/DNS advice below would be misleading.
      console.error(
        "\nMongoDB is not running on this computer (nothing is listening on port 27017). Fix it one of two ways:\n" +
        "  A) Start local MongoDB:\n" +
        "       Windows : open Services (Win+R -> services.msc) -> start \"MongoDB Server\"   (or run: net start MongoDB)\n" +
        "       macOS   : brew services start mongodb-community\n" +
        "       Linux   : sudo systemctl start mongod\n" +
        "     (not installed? get MongoDB Community Server from mongodb.com/try/download/community)\n" +
        "  B) Use MongoDB Atlas instead: put your Atlas connection string in MONGO_URI in backend/.env\n" +
        "     (it starts with mongodb+srv://), then restart the backend.\n"
      );
    } else if (/querySrv|ECONNREFUSED|ENOTFOUND|ETIMEOUT/i.test(error.message)) {
      console.error(
        "\nThis looks like a DNS/network issue reaching your MongoDB Atlas cluster, not a bug in the app. Things to check:\n" +
        "  1. You have an active internet connection right now.\n" +
        "  2. Your MONGO_URI in backend/.env has no typos (compare it against the exact string from Atlas -> Connect).\n" +
        "  3. Try switching networks (e.g. mobile hotspot instead of Wi-Fi) or a public DNS (8.8.8.8 / 1.1.1.1) -\n" +
        "     some ISPs and campus/office networks block the DNS SRV lookups mongodb+srv:// needs.\n" +
        "  4. In Atlas -> Network Access, make sure your current IP is allowed (or temporarily allow 0.0.0.0/0 while testing).\n" +
        "  5. If it still fails, use the non-SRV connection string from Atlas -> Connect -> Drivers -> \"older version\"\n" +
        "     (starts with mongodb:// and lists multiple hosts) instead of mongodb+srv://, since that skips SRV DNS entirely.\n"
      );
    }

    process.exit(1);
  }
};

module.exports = connectDB;
