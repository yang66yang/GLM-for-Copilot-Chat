import * as vscode from 'vscode';
import { createPostToolReasoningKey, createToolReasoningKey, pruneReasoningCache } from './cache';
import { observeCancellationToken, type CacheDiagnosticsRun } from './diagnostics';
import type { PreparedRequest } from './request';

export function streamChatCompletion({
	prepared,
	progress,
	token,
	reasoningCache,
	getCharsPerToken,
	setCharsPerToken,
}: {
	prepared: PreparedRequest;
	progress: vscode.Progress<unknown>;
	token: vscode.CancellationToken;
	reasoningCache: Map<string, { text: string; timestamp: number }>;
	getCharsPerToken: () => number;
	setCharsPerToken: (v: number) => void;
}): Promise<void> {
	const state = {
		accumulatedReasoning: '',
		emittedToolCallIds: [] as string[],
	};

	const cancelListener = observeCancellationToken(
		token,
		prepared.cacheDiagnostics,
		() => {
			cacheEmittedToolCallReasoningOnCancellation(
				prepared.isThinkingModel,
				state,
				reasoningCache,
			);
		},
	);

	return prepared.client
		.streamChatCompletion(
			prepared.request,
			{
				onContent: (content) => {
					progress.report(new vscode.LanguageModelTextPart(content));
				},
				onThinking: (text) => {
					handleThinking(text, state, progress);
				},
				onToolCall: (toolCall) => {
					handleToolCall(toolCall, state, progress);
				},
				onError: (error) => {
					throw error;
				},
				onDone: () => {
					finalizeReasoningCache(
						prepared.isThinkingModel,
						prepared.trailingToolResultIds,
						state,
						reasoningCache,
						prepared.cacheDiagnostics,
					);
				},
				onUsage: (usage) => {
					const charsPerToken = updateCharsPerToken(
						prepared.totalRequestChars,
						usage,
						getCharsPerToken(),
					);
					setCharsPerToken(charsPerToken);
					prepared.cacheDiagnostics.onUsage(
						usage as unknown as Record<string, number>,
						charsPerToken,
					);
				},
			},
			token,
		)
		.finally(() => {
			cancelListener.dispose();
		});
}

function handleThinking(
	text: string,
	state: { accumulatedReasoning: string },
	progress: vscode.Progress<unknown>,
): void {
	state.accumulatedReasoning += text;
	const VSCode = vscode as unknown as {
		LanguageModelThinkingPart: new (text: string) => vscode.LanguageModelTextPart;
	};
	progress.report(new VSCode.LanguageModelThinkingPart(text));
}

function handleToolCall(
	toolCall: { id: string; function: { name: string; arguments: string } },
	state: { emittedToolCallIds: string[] },
	progress: vscode.Progress<unknown>,
): void {
	state.emittedToolCallIds.push(toolCall.id);
	try {
		const args = JSON.parse(toolCall.function.arguments);
		progress.report(
			new vscode.LanguageModelToolCallPart(toolCall.id, toolCall.function.name, args),
		);
	} catch {
		progress.report(
			new vscode.LanguageModelToolCallPart(
				toolCall.id,
				toolCall.function.name,
				{},
			),
		);
	}
}

function finalizeReasoningCache(
	isThinkingModel: boolean,
	trailingToolResultIds: string[],
	state: { accumulatedReasoning: string; emittedToolCallIds: string[] },
	reasoningCache: Map<string, { text: string; timestamp: number }>,
	cacheDiagnostics: CacheDiagnosticsRun,
): void {
	if (isThinkingModel && state.accumulatedReasoning) {
		const entry = {
			text: state.accumulatedReasoning,
			timestamp: Date.now(),
		};
		if (state.emittedToolCallIds.length > 0) {
			for (const toolCallId of state.emittedToolCallIds) {
				reasoningCache.set(createToolReasoningKey(toolCallId), entry);
			}
		} else if (trailingToolResultIds.length > 0) {
			reasoningCache.set(
				createPostToolReasoningKey(trailingToolResultIds),
				entry,
			);
		}
	}

	const cacheSizeBeforePrune = reasoningCache.size;
	pruneReasoningCache(reasoningCache, false);
	const evictedReasoningEntries = Math.max(
		0,
		cacheSizeBeforePrune - reasoningCache.size,
	);

	cacheDiagnostics.onDone({
		reasoningCacheSize: reasoningCache.size,
		evictedReasoningEntries,
		emittedToolCalls: state.emittedToolCallIds.length,
		trailingToolResults: trailingToolResultIds.length,
	});
}

function cacheEmittedToolCallReasoningOnCancellation(
	isThinkingModel: boolean,
	state: { accumulatedReasoning: string; emittedToolCallIds: string[] },
	reasoningCache: Map<string, { text: string; timestamp: number }>,
): void {
	if (
		!isThinkingModel ||
		!state.accumulatedReasoning ||
		state.emittedToolCallIds.length === 0
	) {
		return;
	}
	const entry = {
		text: state.accumulatedReasoning,
		timestamp: Date.now(),
	};
	for (const toolCallId of state.emittedToolCallIds) {
		reasoningCache.set(createToolReasoningKey(toolCallId), entry);
	}
	pruneReasoningCache(reasoningCache, false);
}

function updateCharsPerToken(
	totalRequestChars: number,
	usage: { prompt_tokens: number },
	charsPerToken: number,
): number {
	if (totalRequestChars > 0 && usage.prompt_tokens > 0) {
		const observedRatio = totalRequestChars / usage.prompt_tokens;
		return charsPerToken * 0.7 + observedRatio * 0.3;
	}
	return charsPerToken;
}
