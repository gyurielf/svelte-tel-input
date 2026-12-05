import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Vercel Ignored Build Step: exit 0 = skip the build, exit 1 = build.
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

const DEFAULT_BRANCH = 'main';

/**
 * Pick the commit to diff against.
 * 1. The last successful deployment of this branch (VERCEL_GIT_PREVIOUS_SHA), if it is in the clone.
 * 2. On a branch's first deployment: the merge-base with origin/main, so a new PR's whole
 *    change set is judged (never just HEAD^, which would ignore earlier commits of the push).
 * 3. Otherwise null, which means build.
 * `git` runs a git command and throws on failure.
 */
export const resolveBase = ({ previous, branch, head, git }) => {
	const isCommit = (sha) => {
		try {
			git('cat-file', '-e', `${sha}^{commit}`);
			return true;
		} catch {
			return false;
		}
	};
	if (previous && isCommit(previous)) return { base: previous, source: 'previous deployment' };
	if (!branch || branch === DEFAULT_BRANCH) return { base: null, source: 'none' };

	const mergeBase = (ref) => {
		try {
			return git('merge-base', head, ref).trim() || null;
		} catch {
			return null;
		}
	};
	let base = mergeBase(`origin/${DEFAULT_BRANCH}`);
	if (!base) {
		// Vercel's clone may be shallow or lack origin/main: fetch main, remember its tip
		// (FETCH_HEAD changes on the next fetch), then deepen the existing shallow history.
		let mainTip = null;
		try {
			git('fetch', '--no-tags', '--depth=200', 'origin', DEFAULT_BRANCH);
			mainTip = git('rev-parse', 'FETCH_HEAD').trim() || null;
		} catch {
			mainTip = null;
		}
		try {
			git('fetch', '--no-tags', '--deepen=200', 'origin');
		} catch {
			// Not shallow, or deepening unsupported: merge-base may still connect.
		}
		base = (mainTip && mergeBase(mainTip)) || mergeBase(`origin/${DEFAULT_BRANCH}`);
	}
	return base ? { base, source: `merge-base with ${DEFAULT_BRANCH}` } : { base: null, source: 'none' };
};

const main = () => {
	const branch = process.env.VERCEL_GIT_COMMIT_REF;
	const head = process.env.VERCEL_GIT_COMMIT_SHA || 'HEAD';
	const previous = process.env.VERCEL_GIT_PREVIOUS_SHA;

	try {
		const top = execFileSync('git', ['rev-parse', '--show-toplevel'], {
			encoding: 'utf8'
		}).trim();
		const git = (...args) =>
			execFileSync('git', ['-C', top, ...args], {
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'pipe'],
				timeout: 30_000
			});

		const { base, source } = resolveBase({ previous, branch, head, git });
		if (!base) {
			console.log('[vercel-ignore] no usable base SHA, building');
			process.exit(1);
		}
		console.log(`[vercel-ignore] base ${base} (${source})`);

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
