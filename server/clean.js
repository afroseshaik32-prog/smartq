// SmartQ: delete test data, keep the Super Admin account.
// Preview:  node clean.js
// Delete:   node clean.js --yes
require("dotenv").config();
const mongoose = require("mongoose");

const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
const keep = { role: { $regex: /^super[-_ ]?admin$/i } };

async function main() {
  if (!uri) throw new Error("MongoDB URI not found. Check the variable name in your .env file.");
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  console.log("Database:", db.databaseName);

  // Safety check: stop if there is no Super Admin to keep
  const admins = await db.collection("users").countDocuments(keep);
  if (admins === 0) throw new Error("No Super Admin found in 'users'. Nothing was deleted.");
  console.log("Super Admin accounts kept:", admins);

  const reallyDelete = process.argv.includes("--yes");
  const collections = await db.listCollections({ type: "collection" }).toArray();

  for (const { name } of collections) {
    if (name.startsWith("system.")) continue;
    const filter = name === "users" ? { $nor: [keep] } : {};
    const col = db.collection(name);
    if (reallyDelete) {
      const result = await col.deleteMany(filter);
      console.log(`${name}: deleted ${result.deletedCount}`);
    } else {
      console.log(`${name}: would delete ${await col.countDocuments(filter)}`);
    }
  }

  if (!reallyDelete) console.log("\nPreview only. Run: node clean.js --yes");
}

main()
  .catch((err) => console.error(err.message))
  .finally(() => mongoose.disconnect());