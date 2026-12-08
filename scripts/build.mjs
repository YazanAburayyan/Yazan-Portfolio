import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';

await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
await mkdir('dist/assets', { recursive: true });
await copyFile('assets/Yazan_Aburayyan_Software_Developer_CV.pdf', 'dist/assets/Yazan_Aburayyan_Software_Developer_CV.pdf');
for (const directory of ['assets/icons', 'Certifications & Training']) {
  await mkdir(join('dist', directory), { recursive: true });
  for (const file of await readdir(directory)) {
    await copyFile(join(directory, file), join('dist', directory, file));
  }
}
console.log('Static production build ready in dist/. No environment variables or dependencies.');
