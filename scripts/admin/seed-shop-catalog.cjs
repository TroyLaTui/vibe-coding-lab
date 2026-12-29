// Opens the Shop with the gifts in shop-catalog.json. Prices there are buying budgets in VND.
// Safe to run again: an existing policy and gifts already added (even if edited) are left alone.
const path = require('node:path');
const backend = path.resolve(__dirname, '../../fullstack-todo-app-jwt-authentication');
require(path.join(backend, 'node_modules/ts-node')).register({
  project: path.join(backend, 'tsconfig.json'), transpileOnly: true,
});
const { PrismaClient } = require(path.join(backend, 'node_modules/@prisma/client'));
const { readShopPolicy, setShopPolicy, quoteShopItem } = require(path.join(backend, 'src/services/shopPolicy'));
const { shopItemCreateInput, shopPolicyInput } = require(path.join(backend, 'src/validators/shopValidators'));
const catalog = require('./shop-catalog.json');

async function seedShopCatalog(db) {
  const configured = await db.shopSettings.count() > 0;
  if (!configured) await setShopPolicy(db, shopPolicyInput.parse(catalog.policy));
  return db.$transaction(async tx => {
    const policy = await readShopPolicy(tx, true);
    const data = catalog.items.map(({ key, ...item }, sortOrder) => ({
      ...shopItemCreateInput.parse({ ...item, sortOrder, active: true }),
      sampleKey: 'shop-catalog-' + key, priceCoins: quoteShopItem(policy, item.tier, item.priceVnd),
    }));
    const { count } = await tx.shopItem.createMany({ data, skipDuplicates: true });
    return { policyCreated: !configured, created: count, skipped: data.length - count };
  });
}

async function main(args) {
  if (args.length || !process.env.DATABASE_URL) throw new Error('Explicit DATABASE_URL required.');
  const db = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
  try {
    console.log(JSON.stringify(await seedShopCatalog(db)));
  } finally {
    await db.$disconnect();
  }
}

module.exports = { seedShopCatalog };
if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    // Domain messages only: Prisma errors may include connection details.
    console.error(error.code?.startsWith?.('SHOP_') ? error.message
      : 'Could not seed the Shop catalog. Check the explicit DATABASE_URL and omit arguments.');
    process.exitCode = 1;
  });
}
