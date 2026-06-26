/* eslint-disable no-console */
import { MongoClient } from 'mongodb';

/**
 * One-time initiation of the local single-node replica set on port 27018.
 * Safe to run repeatedly: if the set is already initialised it just reports OK.
 */
async function main(): Promise<void> {
  const url = 'mongodb://127.0.0.1:27018/?directConnection=true';
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const admin = client.db('admin');

  try {
    const status = await admin.command({ replSetGetStatus: 1 });
    console.log(`[init-replset] already initialised: set=${status.set}, ok`);
  } catch (err) {
    const code = (err as { code?: number }).code;
    // 94 = NotYetInitialized
    if (code === 94) {
      await admin.command({
        replSetInitiate: {
          _id: 'rs0',
          members: [{ _id: 0, host: '127.0.0.1:27018' }],
        },
      });
      console.log('[init-replset] replSetInitiate sent. Waiting for PRIMARY...');
      // Poll until a primary is elected.
      for (let i = 0; i < 30; i += 1) {
        try {
          const hello = await admin.command({ hello: 1 });
          if (hello.isWritablePrimary) {
            console.log('[init-replset] PRIMARY is ready.');
            break;
          }
        } catch {
          /* keep polling */
        }
        await new Promise((r) => setTimeout(r, 1000));
      }
    } else {
      throw err;
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('[init-replset] failed', err);
  process.exit(1);
});
