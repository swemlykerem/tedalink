import { openDatabase } from "../src/server/db/client";
import { seedDemo } from "../src/server/db/seed";

async function run() {
  const connection = await openDatabase();
  try {
    await connection.migrate();
    if (process.argv[2] === "seed") {
      await connection.db.transaction(tx => seedDemo(tx));
      console.log("Demo organizations seeded.");
    } else {
      console.log("Migrations applied.");
    }
  } finally {
    await connection.close();
  }
}

run().catch(() => {
  // Driver errors can include the database URL or SQL parameter values.
  console.error("Database setup failed. Check the connection and migration state.");
  process.exitCode = 1;
});
