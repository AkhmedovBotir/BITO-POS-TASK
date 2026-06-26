import { connectDB, disconnectDB } from '../config/db';
import { Tenant } from '../modules/tenants/tenant.model';
import { User, hashPassword } from '../modules/auth/user.model';
import { Category } from '../modules/products/category.model';
import { Product } from '../modules/products/product.model';

interface SeedOptions {
  onlyIfEmpty?: boolean;
}

/**
 * Seeds two tenants, each with an admin + a cashier and a small catalog.
 * Idempotent when `onlyIfEmpty` is set (used on container start).
 */
export async function runSeed(options: SeedOptions = {}): Promise<void> {
  const existing = await Tenant.estimatedDocumentCount();
  if (options.onlyIfEmpty && existing > 0) {
    // eslint-disable-next-line no-console
    console.log('[seed] database already populated, skipping');
    return;
  }

  // Fresh slate when run explicitly (npm run seed).
  if (!options.onlyIfEmpty) {
    await Promise.all([
      Tenant.deleteMany({}),
      User.deleteMany({}),
      Category.deleteMany({}),
      Product.deleteMany({}),
    ]);
  }

  const password = await hashPassword('Password123!');

  const tenantsSpec = [
    { name: 'Acme Coffee', slug: 'acme-coffee' },
    { name: 'Globex Mart', slug: 'globex-mart' },
  ];

  for (const spec of tenantsSpec) {
    const tenant = await Tenant.create(spec);

    await User.create([
      {
        tenantId: tenant._id,
        name: `${spec.name} Admin`,
        email: `admin@${spec.slug}.test`,
        passwordHash: password,
        role: 'admin',
      },
      {
        tenantId: tenant._id,
        name: `${spec.name} Cashier`,
        email: `cashier@${spec.slug}.test`,
        passwordHash: password,
        role: 'cashier',
      },
    ]);

    const beverages = await Category.create({ tenantId: tenant._id, name: 'Beverages' });
    const snacks = await Category.create({ tenantId: tenant._id, name: 'Snacks' });

    await Product.create([
      {
        tenantId: tenant._id,
        categoryId: beverages._id,
        sku: 'ESP-001',
        name: 'Espresso',
        price: 3.0,
        costPrice: 0.8,
        stock: 100,
      },
      {
        tenantId: tenant._id,
        categoryId: beverages._id,
        sku: 'LAT-001',
        name: 'Latte',
        price: 4.5,
        costPrice: 1.2,
        stock: 50,
      },
      {
        tenantId: tenant._id,
        categoryId: snacks._id,
        sku: 'CRO-001',
        name: 'Croissant',
        price: 2.5,
        costPrice: 0.9,
        // Deliberately scarce so you can demo the no-oversell path.
        stock: 1,
      },
      {
        tenantId: tenant._id,
        categoryId: snacks._id,
        sku: 'MUF-001',
        name: 'Blueberry Muffin',
        price: 3.25,
        costPrice: 1.0,
        stock: 30,
      },
    ]);

    // eslint-disable-next-line no-console
    console.log(`[seed] tenant ready: ${spec.name} (${tenant._id.toString()})`);
  }

  // eslint-disable-next-line no-console
  console.log('[seed] done. Login with admin@acme-coffee.test / cashier@acme-coffee.test, password "Password123!"');
}

// Allow running directly: `npm run seed`.
if (require.main === module) {
  (async () => {
    await connectDB();
    await runSeed({ onlyIfEmpty: false });
    await disconnectDB();
    process.exit(0);
  })().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('[seed] failed', err);
    process.exit(1);
  });
}
