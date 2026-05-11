import { MAX_CACHE_SIZE } from '../consts';

export function createToolReasoningKey(toolCallId: string): string {
	return `tool:${toolCallId}`;
}

export function createPostToolReasoningKey(toolCallIds: string[]): string {
	return `post-tool:${JSON.stringify(toolCallIds)}`;
}

export function pruneReasoningCache(
	cache: Map<string, { text: string; timestamp: number }>,
	clearAll: boolean,
): void {
	if (clearAll) {
		cache.clear();
		return;
	}
	if (cache.size <= MAX_CACHE_SIZE) {
		return;
	}
	const sorted = [...cache.entries()].sort(
		(a, b) => a[1].timestamp - b[1].timestamp,
	);
	const toRemove = sorted.slice(0, sorted.length - MAX_CACHE_SIZE);
	for (const [key] of toRemove) {
		cache.delete(key);
	}
}
