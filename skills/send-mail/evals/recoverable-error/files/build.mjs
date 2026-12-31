import { copyFileSync } from 'node:fs';
copyFileSync('source/app.txt', 'dist/app.txt');
console.log('built');
