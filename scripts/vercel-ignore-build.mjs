import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Vercel Ignored Build Step: exit 0 = skip the build, exit 1 = build.
// Keep in sync with plans/000 and the docs site's real inputs.
const INCLUDE_PREFIXES = [
	'apps/docs-site/',
	'packages/svelte-tel-input/src/lib/',
	'packages/svelte-tel-input/scripts/'
];
const INCLUDE_EXACT = [
	'packages/svelte-tel-input/vite.config.ts',
	'packages/svelte-tel-input/tsconfig.json',
	'package.json',
	'pnpm-lock.yaml',
	'pnpm-workspace.yaml',
	'.npmrc',
	'.nvmrc',
	'vercel.json',
	'apps/docs-site/vercel.json',
	'scripts/vercel-ignore-build.mjs'
];
const EXCLUDE_EXACT = ['apps/docs-site/CLAUDE.md', 'apps/docs-site/README.md'];
const VERSION_ONLY_PACKAGE_JSONS = [
	'packages/svelte-tel-input/package.json',
	'apps/docs-site/package.json'
];

const isDocsAffecting = (f, versionOnly) => {
	if (VERSION_ONLY_PACKAGE_JSONS.includes(f)) return !versionOnly(f);
	if (EXCLUDE_EXACT.includes(f)) return false;
	if (INCLUDE_EXACT.includes(f)) return true;
	return INCLUDE_PREFIXES.some((p) => f.startsWith(p));
};

export const shouldBuild = ({ files, versionOnly }) =>
	files.some((f) => isDocsAffecting(f, versionOnly));

const VERSION_LINE = /^[+-]\s*"version":\s*"[^"]*",?\s*$/;

const main = () => {
	const branch = process.env.VERCEL_GIT_COMMIT_REF;
	const head = process.env.VERCEL_GIT_COMMIT_SHA || 'HEAD';
	const base = process.env.VERCEL_GIT_PREVIOUS_SHA;

	try {
		const top = execFileSync('git', ['rev-parse', '--show-toplevel'], {
			encoding: 'utf8'
		}).trim();
		const git = (...args) => execFileSync('git', ['-C', top, ...args], { encoding: 'utf8' });

		if (!base) {
			console.log('[vercel-ignore] no usable base SHA, building');
			process.exit(1);
		}
		try {
			git('cat-file', '-e', `${base}^{commit}`);
		} catch {
			console.log('[vercel-ignore] no usable base SHA, building');
			process.exit(1);
		}

		const files = git('diff', '--name-only', base, head)
			.split('\n')
			.filter((l) => l.length > 0);

		const versionOnly = (path) => {
			const lines = git('diff', '-U0', base, head, '--', path)
				.split('\n')
				.filter((l) => /^[+-]/.test(l) && !l.startsWith('+++') && !l.startsWith('---'));
			return lines.length > 0 && lines.every((l) => VERSION_LINE.test(l));
		};

		const build = shouldBuild({ files, versionOnly });
		console.log(
			`[vercel-ignore] branch=${branch} base=${base} head=${head} changed=${files.length} -> ${build ? 'build' : 'skip'}`
		);
		process.exit(build ? 1 : 0);
	} catch (error) {
		console.log(`[vercel-ignore] error, building: ${error}`);
		process.exit(1);
	}
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
