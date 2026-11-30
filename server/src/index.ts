import { createApp } from './app';
import { env } from './config/env';
import { connectDB } from './db/connect';

async function main(): Promise<void> {
  await connectDB();

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`Cravings Hour API listening on http://localhost:${env.PORT}`);
  });
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
