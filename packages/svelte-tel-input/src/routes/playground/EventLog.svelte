<script lang="ts" module>
	export type LogKind = 'callback' | 'dom' | 'api' | 'form' | 'external';
	export interface LogEntry {
		id: number;
		/** ms since the log was started or cleared */
		t: number;
		instance: number;
		kind: LogKind;
		name: string;
		detail: string;
	}
</script>

<script lang="ts">
	let {
		entries,
		paused = $bindable(false),
		onClear
	}: { entries: LogEntry[]; paused?: boolean; onClear: () => void } = $props();

	const KINDS: LogKind[] = ['callback', 'api', 'external', 'form', 'dom'];
	const shown = $state<Record<LogKind, boolean>>({
		callback: true,
		api: true,
		external: true,
		form: true,
		dom: false
	});
	let copied = $state(false);

	const visible = $derived(entries.filter((e) => shown[e.kind]));

	const copy = async () => {
		await navigator.clipboard.writeText(JSON.stringify(visible, null, 2));
		copied = true;
		setTimeout(() => (copied = false), 1200);
	};
</script>

<div class="log">
	<div class="toolbar">
		{#each KINDS as kind (kind)}
			<label class="kind kind-{kind}">
				<input type="checkbox" bind:checked={shown[kind]} />
				{kind}
			</label>
		{/each}
		<span class="spacer"></span>
		<label><input type="checkbox" bind:checked={paused} /> pause</label>
		<button type="button" onclick={copy}>{copied ? 'copied' : 'copy JSON'}</button>
		<button type="button" onclick={onClear}>clear</button>
	</div>
	<ol class="entries">
		{#each visible as entry (entry.id)}
			<li class="kind-{entry.kind}">
				<span class="t">+{entry.t}ms</span>
				<span class="i">#{entry.instance}</span>
				<span class="name">{entry.name}</span>
				<code class="detail">{entry.detail}</code>
			</li>
		{:else}
			<li class="empty">No events yet.</li>
		{/each}
	</ol>
</div>

<style>
	.log {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.5rem;
		align-items: center;
		font-size: 0.75rem;
		padding-bottom: 0.5rem;
	}
	.spacer {
		flex: 1;
	}
	.entries {
		list-style: none;
		margin: 0;
		padding: 0;
		overflow: auto;
		max-height: 28rem;
		font-family: var(--mono);
		font-size: 0.75rem;
		border: 1px solid var(--border);
		border-radius: 6px;
	}
	li {
		display: grid;
		grid-template-columns: 4.5rem 1.6rem 8.5rem 1fr;
		gap: 0.5rem;
		padding: 0.25rem 0.5rem;
		border-bottom: 1px solid var(--border);
		border-left: 3px solid transparent;
	}
	li.empty {
		display: block;
		color: var(--muted);
	}
	.t,
	.i {
		color: var(--muted);
	}
	.name {
		font-weight: 600;
	}
	.detail {
		white-space: pre-wrap;
		word-break: break-all;
	}
	.kind-callback {
		border-left-color: #2f7de1;
	}
	.kind-dom {
		border-left-color: #999;
	}
	.kind-api {
		border-left-color: #9b51e0;
	}
	.kind-form {
		border-left-color: #e2861b;
	}
	.kind-external {
		border-left-color: #27a35f;
	}
	label.kind {
		border-left: 3px solid;
		padding-left: 0.25rem;
	}
</style>
