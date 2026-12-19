import { createApp } from './src/app.js';
import { openDatabase, DB_FILE } from './src/db.js';

const port = Number(process.env.PORT) || 4000;

createApp(openDatabase(DB_FILE)).listen(port, (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use. Set PORT to another number.` : err);
    process.exit(1);
  }
  console.log(`Murmur is running at http://localhost:${port}`);
});
