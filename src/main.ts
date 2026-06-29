import { run } from './cli/index.js';

run(process.argv).catch((err) => {
  console.error(err);
  process.exit(1);
});