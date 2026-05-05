import "dotenv/config";
import { connectDB } from "../server/db";
import { Product } from "../shared/schema";

const demoOutOfStockNames = ["Banana - Yellow", "Potato", "Onion"];
const groceryCategoryId = "fruits-vegetables";

async function main() {
  await connectDB();

  const outOfStockResult = await Product.updateMany(
    { name: { $in: demoOutOfStockNames } },
    { $set: { stock: 0 } },
  );

  const restoreResult = await Product.updateMany(
    {
      categoryId: groceryCategoryId,
      name: { $nin: demoOutOfStockNames },
      isActive: true,
      stock: { $lte: 0 },
    },
    { $set: { stock: 100 } },
  );

  console.log(
    JSON.stringify({
      outOfStockNames: demoOutOfStockNames,
      outOfStockMatched: outOfStockResult.matchedCount,
      outOfStockModified: outOfStockResult.modifiedCount,
      restoredInStock: restoreResult.modifiedCount,
    }),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Product.db.close();
  });