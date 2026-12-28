import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const docsRoot = resolve(root, 'docs-site');
const docsDist = resolve(docsRoot, 'dist');
const target = resolve(root, 'dist', 'docs');

if (!existsSync(resolve(root, 'dist', 'index.html'))) {
    console.error('Run `npm run build` before embedding the docs site.');
    process.exit(1);
}
if (!existsSync(resolve(docsRoot, 'node_modules'))) {
    console.error(
        'docs-site dependencies are missing. Run `npm --prefix docs-site install` first.',
    );
    process.exit(1);
}

const result = spawnSync('npm run build', {
    cwd: docsRoot,
    shell: true,
    stdio: 'inherit',
});
if (result.error) {
    console.error(result.error.message);
    process.exit(1);
}
if (result.status !== 0) {
    process.exit(result.status ?? 1);
}

rmSync(target, { recursive: true, force: true });
cpSync(docsDist, target, { recursive: true });
console.log('Embedded docs-site/dist into dist/docs for https://www.initai.site/docs/.');
