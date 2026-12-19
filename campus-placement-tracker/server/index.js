import mongoose from 'mongoose';
import { createApp } from './app.js';
import { User } from './models.js';

async function start() {
  const app = createApp(process.env.JWT_SECRET);
  if (!process.env.MONGO_URI) throw new Error('Set MONGO_URI in .env.');
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  await User.init();

  const port = process.env.PORT || 4000;
  const server = app.listen(Number(port), '127.0.0.1', () => console.log('Placement API listening at http://127.0.0.1:' + port));
  server.on('error', async (error) => {
    console.error('Unable to start the API:', error.code ?? error.name);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
  process.once('SIGINT', () => server.close(() => mongoose.disconnect()));
  process.once('SIGTERM', () => server.close(() => mongoose.disconnect()));
}

start().catch(async (error) => {
  if (error.syscall === 'querySrv') {
    console.error('Startup failed: Atlas DNS lookup failed (' + error.code + ').');
  } else if (process.env.MONGO_URI && process.env.JWT_SECRET) {
    console.error('Startup failed: ' + error.name + '. Check PORT, JWT_SECRET and your MongoDB connection.');
  } else {
    console.error('Startup failed:', error.message);
  }
  await mongoose.disconnect();
  process.exitCode = 1;
});
