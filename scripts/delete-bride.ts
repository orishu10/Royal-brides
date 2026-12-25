// Permanently deletes a bride by email: documents in storage + everything in the database.
// Usage: npm run bride:delete -- <email>             shows what would be deleted
//        npm run bride:delete -- <email> --confirm   deletes it
import { deleteBride, findFilesByEmail } from "../src/lib/bride-deletion";

async function main() {
  const args = process.argv.slice(2);
  const email = args.find((a) => !a.startsWith("--"));
  if (!email) throw new Error("Usage: npm run bride:delete -- <email> [--confirm]");
  const files = await findFilesByEmail(email);
  if (files.length === 0) return console.log("no files with this email");
  for (const f of files) {
    console.log(`file ${f.id}: ${f.status}, submitted ${f.createdAt.toISOString().slice(0, 10)}, ${f.documents} documents`);
  }
  if (!args.includes("--confirm")) return console.log("nothing deleted. To delete permanently, add --confirm");
  for (const f of files) {
    const { documents } = await deleteBride(f.id);
    console.log(`deleted file ${f.id} and ${documents} documents`);
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
