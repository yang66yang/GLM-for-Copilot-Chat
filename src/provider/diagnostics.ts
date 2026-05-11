import { createHash } from 'crypto';
import * as vscode from 'vscode';
import { getDebugLoggingEnabled } from '../config';
import { IMAGE_DESCRIPTION_UNAVAILABLE, MAX_CACHE_SIZE } from '../consts';
import { logger } from '../logger';

const LARGE_MESSAGE_CHARS = 10_000;
const HASH_WINDOW_CHARS = 2_048;

export function observeCancellationToken(
	token: vscode.CancellationToken,
	diagnosticsRun: CacheDiagnosticsRun,
	onCancellationRequested?: () => void,
): vscode.Disposable {
	let notified = false;
	const notifyCancellationRequested = () => {
		if (notified) {
			return;
		}
		notified = true;
		diagnosticsRun.onCancellationTokenRequested();
		onCancellationRequested?.();
	};
	const listener = token.onCancellationRequested(notifyCancellationRequested);
	if (token.isCancellationRequested) {
		notifyCancellationRequested();
	}
	return listener;
}

export interface CacheDiagnosticsRun {
	onDone(info: {
		reasoningCacheSize: number;
		evictedReasoningEntries: number;
		emittedToolCalls: number;
		trailingToolResults: number;
	}): void;
	onCancellationTokenRequested(): void;
	onUsage(usage: Record<string, number>, charsPerToken: number): void;
}

export interface CacheDiagnosticsRecorder {
	logReasoningCacheCleared(removed: number): void;
	beginRequest(options: {
		request: Record<string, unknown>;
		vscodeModelId: string;
		isThinkingModel: boolean;
		thinkingEffort: string;
		maxTokens: number | undefined;
		reasoningCacheSize: number;
		inputMessages: readonly vscode.LanguageModelChatMessage[];
		resolvedMessages: readonly vscode.LanguageModelChatMessage[];
		visionModelId?: string;
		visionCacheStats?: unknown;
	}): CacheDiagnosticsRun;
}

export function createCacheDiagnosticsRecorder(): CacheDiagnosticsRecorder {
	return new DefaultCacheDiagnosticsRecorder();
}

class DefaultCacheDiagnosticsRecorder implements CacheDiagnosticsRecorder {
	private previousCacheTraces = new Map<
		string,
		CacheTraceSnapshot
	>();
	private lastCacheTrace?: CacheTraceSnapshot;
	private requestId = 0;

	private isEnabled(): boolean {
		return getDebugLoggingEnabled();
	}

	logReasoningCacheCleared(removed: number): void {
		if (removed > 0 && this.isEnabled()) {
			logger.info(
				`reasoning-cache cleared entries=${removed} reason=conversation-start`,
			);
		}
	}

	beginRequest(options: {
		request: Record<string, unknown>;
		vscodeModelId: string;
		isThinkingModel: boolean;
		thinkingEffort: string;
		maxTokens: number | undefined;
		reasoningCacheSize: number;
		inputMessages: readonly vscode.LanguageModelChatMessage[];
		resolvedMessages: readonly vscode.LanguageModelChatMessage[];
		visionModelId?: string;
		visionCacheStats?: unknown;
	}): CacheDiagnosticsRun {
		if (!this.isEnabled()) {
			this.clearCacheTraces();
			return new NoopCacheDiagnosticsRun();
		}

		const requestId = (this.requestId += 1);
		const request = options.request as {
			messages: Record<string, unknown>[];
			tools?: unknown[];
			model: string;
		};
		const cacheTrace = createCacheTraceSnapshot(request);
		const previousCacheTrace = this.previousCacheTraces.get(
			cacheTrace.conversationKey,
		);
		const previousImmediateCacheTrace = this.lastCacheTrace;

		logger.info(`[cache-trace #${requestId}] ${formatCacheTraceSnapshot(cacheTrace)}`);
		logger.info(
			`[cache-trace #${requestId}] request vscodeModel=${options.vscodeModelId}` +
				` apiModel=${request.model}` +
				` thinking=${options.isThinkingModel}` +
				` thinkingEffort=${options.thinkingEffort}` +
				` maxTokens=${options.maxTokens ?? 'api-default'}` +
				` reasoningCache(size=${options.reasoningCacheSize},max=${MAX_CACHE_SIZE})` +
				` inputMessages=${options.inputMessages.length}` +
				` glmMessages=${request.messages.length}`,
		);

		const snapshot = cacheTrace;
		const recorder = this;

		return new ActiveCacheDiagnosticsRun(recorder, requestId, snapshot);
	}

	private clearCacheTraces(): void {
		this.lastCacheTrace = undefined;
		this.previousCacheTraces.clear();
	}

	rememberCacheTrace(snapshot: CacheTraceSnapshot): void {
		this.lastCacheTrace = snapshot;
		this.previousCacheTraces.delete(snapshot.conversationKey);
		this.previousCacheTraces.set(snapshot.conversationKey, snapshot);
		while (this.previousCacheTraces.size > 50) {
			const oldestKey = this.previousCacheTraces.keys().next().value;
			if (!oldestKey) {
				break;
			}
			this.previousCacheTraces.delete(oldestKey);
		}
	}
}

class ActiveCacheDiagnosticsRun implements CacheDiagnosticsRun {
	private cancellationLogged = false;

	constructor(
		private recorder: DefaultCacheDiagnosticsRecorder,
		private requestId: number,
		private snapshot: CacheTraceSnapshot,
	) {}

	onDone(info: {
		reasoningCacheSize: number;
		evictedReasoningEntries: number;
		emittedToolCalls: number;
		trailingToolResults: number;
	}): void {
		logger.info(
			`[cache-trace #${this.requestId}] reasoningCache afterDone size=${info.reasoningCacheSize}` +
				` max=${MAX_CACHE_SIZE}` +
				` evicted=${info.evictedReasoningEntries}` +
				` emittedToolCalls=${info.emittedToolCalls}` +
				` trailingToolResults=${info.trailingToolResults}`,
		);
		this.recorder.rememberCacheTrace(this.snapshot);
	}

	onCancellationTokenRequested(): void {
		if (this.cancellationLogged) {
			return;
		}
		this.cancellationLogged = true;
		logger.info(
			`[cache-trace #${this.requestId}] cancellation token requested; aborting stream`,
		);
	}

	onUsage(usage: Record<string, number>, charsPerToken: number): void {
		const cacheHit = usage.prompt_cache_hit_tokens ?? 0;
		const cacheMiss = usage.prompt_cache_miss_tokens ?? 0;
		logger.info(
			`tokens #${this.requestId}: prompt=${usage.prompt_tokens} completion=${usage.completion_tokens}` +
				` | cache: hit=${cacheHit} miss=${cacheMiss}` +
				` | chars/tok=${charsPerToken.toFixed(2)}`,
		);
	}
}

class NoopCacheDiagnosticsRun implements CacheDiagnosticsRun {
	onDone(): void {}
	onCancellationTokenRequested(): void {}
	onUsage(usage: Record<string, number>, charsPerToken: number): void {
		const cacheHit = usage.prompt_cache_hit_tokens ?? 0;
		const cacheMiss = usage.prompt_cache_miss_tokens ?? 0;
		logger.info(
			`tokens: prompt=${usage.prompt_tokens} completion=${usage.completion_tokens}` +
				` | cache: hit=${cacheHit} miss=${cacheMiss}` +
				` | chars/tok=${charsPerToken.toFixed(2)}`,
		);
	}
}

interface CacheTraceSnapshot {
	fingerprint: string;
	conversationKey: string;
	messageCount: number;
}

function createCacheTraceSnapshot(request: {
	messages: Record<string, unknown>[];
	tools?: unknown[];
	model: string;
}): CacheTraceSnapshot {
	const firstMessage = request.messages[0];
	const conversationKey = hashString(
		`${request.model}:${firstMessage ? stableStringify(firstMessage) : 'empty'}`,
	);
	return {
		fingerprint: hashString(stableStringify(request)),
		conversationKey,
		messageCount: request.messages.length,
	};
}

function formatCacheTraceSnapshot(snapshot: CacheTraceSnapshot): string {
	return (
		`fingerprint=${snapshot.fingerprint} conversation=${snapshot.conversationKey}` +
		` messages=${snapshot.messageCount}`
	);
}

function stableStringify(value: unknown): string {
	if (value === null || typeof value !== 'object') {
		return JSON.stringify(value);
	}
	if (Array.isArray(value)) {
		return `[${value.map((item) => stableStringify(item)).join(',')}]`;
	}
	const entries = Object.entries(value as Record<string, unknown>)
		.filter(([, entryValue]) => entryValue !== undefined)
		.sort(([left], [right]) => left.localeCompare(right));
	return `{${entries
		.map(
			([key, entryValue]) =>
				`${JSON.stringify(key)}:${stableStringify(entryValue)}`,
		)
		.join(',')}}`;
}

function hashString(value: string): string {
	return createHash('sha256').update(value).digest('hex').slice(0, 12);
}
