import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveBase, shouldBuild } from './vercel-ignore-build.mjs';

const no = () => false;
const yes = () => true;

test('ci-only change skips', () => {
	assert.equal(shouldBuild({ files: ['.github/workflows/release.yml'], versionOnly: no }), false);
});

test('library test-only change skips', () => {
	assert.equal(
		shouldBuild({ files: ['packages/svelte-tel-input/src/tests/x.spec.ts'], versionOnly: no }),
		false
	);
});

const release = [
	'.changeset/a.md',
	'packages/svelte-tel-input/CHANGELOG.md',
	'packages/svelte-tel-input/package.json'
];

test('version-only release skips', () => {
	assert.equal(shouldBuild({ files: release, versionOnly: yes }), false);
});

test('package.json with real changes builds', () => {
	assert.equal(shouldBuild({ files: release, versionOnly: no }), true);
});

test('docs-site component builds', () => {
	assert.equal(
		shouldBuild({ files: ['apps/docs-site/src/components/HeroAnimation.svelte'], versionOnly: no }),
		true
	);
});

test('docs-site tests build', () => {
	assert.equal(
		shouldBuild({ files: ['apps/docs-site/tests/tel-input.spec.ts'], versionOnly: no }),
		true
	);
});

test('docs meta skips', () => {
	assert.equal(
		shouldBuild({
			files: ['apps/docs-site/CLAUDE.md', 'plans/README.md', 'README.md'],
			versionOnly: no
		}),
		false
	);
});

test('library src/lib builds', () => {
	assert.equal(
		shouldBuild({ files: ['packages/svelte-tel-input/src/lib/utils/helpers.ts'], versionOnly: no }),
		true
	);
});

test('lockfile builds', () => {
	assert.equal(shouldBuild({ files: ['pnpm-lock.yaml'], versionOnly: no }), true);
});

test('skip machinery builds', () => {
	for (const f of ['scripts/vercel-ignore-build.mjs', 'vercel.json', 'apps/docs-site/vercel.json']) {
		assert.equal(shouldBuild({ files: [f], versionOnly: no }), true, f);
	}
});

test('e2e and routes skip', () => {
	assert.equal(
		shouldBuild({
			files: [
				'packages/svelte-tel-input/e2e/smoke.spec.ts',
				'packages/svelte-tel-input/src/routes/harness/+page.svelte'
			],
			versionOnly: no
		}),
		false
	);
});

test('empty change list skips', () => {
	assert.equal(shouldBuild({ files: [], versionOnly: no }), false);
});

// Fake git: `commits` exist in the clone; `mergeBases` maps ref -> merge-base result;
// `fetchMain` is the tip FETCH_HEAD reports after fetching main (null = fetch fails).
const fakeGit = ({ commits = [], mergeBases = {}, fetchMain = null, calls = [] } = {}) => {
	let fetchHead = null;
	return (...args) => {
		calls.push(args.join(' '));
		const [cmd] = args;
		if (cmd === 'cat-file') {
			if (commits.includes(args[2].replace('^{commit}', ''))) return '';
			throw new Error('missing');
		}
		if (cmd === 'merge-base') {
			if (mergeBases[args[2]]) return `${mergeBases[args[2]]}\n`;
			throw new Error('no merge base');
		}
		if (cmd === 'fetch' && args.includes('main')) {
			if (!fetchMain) throw new Error('fetch failed');
			fetchHead = fetchMain;
			return '';
		}
		if (cmd === 'fetch') {
			fetchHead = 'branch-tip';
			return '';
		}
		if (cmd === 'rev-parse') return `${fetchHead}\n`;
		throw new Error(`unexpected git ${args.join(' ')}`);
	};
};

test('uses the previous deployment when it is in the clone', () => {
	const git = fakeGit({ commits: ['prev'] });
	assert.equal(resolveBase({ previous: 'prev', branch: 'feat', head: 'h', git }).base, 'prev');
});

test('first deploy of a branch falls back to merge-base with origin/main', () => {
	const git = fakeGit({ mergeBases: { 'origin/main': 'mb' } });
	const r = resolveBase({ previous: '', branch: 'feat', head: 'h', git });
	assert.equal(r.base, 'mb');
	assert.match(r.source, /merge-base/);
});

test('previous SHA missing from a shallow clone also falls back to merge-base', () => {
	const git = fakeGit({ mergeBases: { 'origin/main': 'mb' } });
	assert.equal(resolveBase({ previous: 'gone', branch: 'feat', head: 'h', git }).base, 'mb');
});

test('fetches main when origin/main is unavailable, using main\'s tip (not the later FETCH_HEAD)', () => {
	const calls = [];
	const git = fakeGit({ fetchMain: 'main-tip', mergeBases: { 'main-tip': 'mb2' }, calls });
	assert.equal(resolveBase({ previous: '', branch: 'feat', head: 'h', git }).base, 'mb2');
	assert.ok(calls.some((c) => c.startsWith('fetch') && c.includes('main')));
	assert.ok(!calls.includes('merge-base h branch-tip'));
});

test('no previous deployment, no merge-base and fetch failing -> null (build)', () => {
	const git = fakeGit();
	assert.equal(resolveBase({ previous: '', branch: 'feat', head: 'h', git }).base, null);
});

test('main never uses the merge-base fallback', () => {
	const git = fakeGit({ mergeBases: { 'origin/main': 'mb' } });
	assert.equal(resolveBase({ previous: '', branch: 'main', head: 'h', git }).base, null);
});
