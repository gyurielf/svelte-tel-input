import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldBuild } from './vercel-ignore-build.mjs';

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
