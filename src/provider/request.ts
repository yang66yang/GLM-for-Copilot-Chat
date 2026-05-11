import * as vscode from 'vscode';
import { ZhipuClient } from '../client';
import { getApiModelId, getBaseUrl, getMaxTokens } from '../config';
import { MODELS } from '../consts';
import { t } from '../i18n';
import { pruneReasoningCache } from './cache';
import { convertMessages, convertTools, countMessageChars } from './convert';
import { getConfiguredThinkingEffort } from './models';
import { resolveImageMessages } from './vision';
import type { CacheDiagnosticsRecorder } from './diagnostics';

export interface PreparedRequest {
	client: ZhipuClient;
	request: Record<string, unknown>;
	isThinkingModel: boolean;
	totalRequestChars: number;
	trailingToolResultIds: string[];
	cacheDiagnostics: import('./diagnostics').CacheDiagnosticsRun;
}

export async function prepareChatRequest({
	authManager,
	modelInfo,
	messages,
	options,
	token,
	reasoningCache,
	cacheDiagnostics,
	getVisionModel,
}: {
	authManager: import('../auth').AuthManager;
	modelInfo: vscode.LanguageModelChatInformation;
	messages: vscode.LanguageModelChatMessage[];
	options: { [key: string]: unknown };
	token: vscode.CancellationToken;
	reasoningCache: Map<string, { text: string; timestamp: number }>;
	cacheDiagnostics: CacheDiagnosticsRecorder;
	getVisionModel: () => Promise<vscode.LanguageModelChat | undefined>;
}): Promise<PreparedRequest> {
	const apiKey = await authManager.getApiKey();
	if (!apiKey) {
		throw new Error(t('auth.notConfigured'));
	}

	const client = new ZhipuClient(getBaseUrl(), apiKey);
	const modelDef = MODELS.find((m) => m.id === modelInfo.id);
	const isThinkingModel = modelDef?.capabilities.thinking ?? false;
	const thinkingEffort = getConfiguredThinkingEffort(options);
	const maxTokens = getMaxTokens();

	clearStaleReasoningCache(messages, reasoningCache, cacheDiagnostics);
	const reasoningCacheSize = reasoningCache.size;

	const visionResolution = await resolveImageMessages(
		messages,
		token,
		getVisionModel,
	);
	const resolvedMessages = visionResolution.messages;
	const glmMessages = convertMessages(
		resolvedMessages,
		isThinkingModel,
		reasoningCache,
	);
	const tools = modelDef?.capabilities.toolCalling
		? convertTools(
				(options as { tools?: vscode.LanguageModelChatTool[] }).tools,
			)
		: undefined;
	const totalRequestChars = countMessageChars(glmMessages);

	const isThinkingEnabled = thinkingEffort !== 'none';

	const request: Record<string, unknown> = {
		model: getApiModelId(modelInfo.id),
		messages: glmMessages,
		stream: true,
		tools,
		tool_choice: tools && tools.length > 0 ? 'auto' : undefined,
		max_tokens: maxTokens,
		...(isThinkingModel
			? {
					thinking: {
						type: isThinkingEnabled ? 'enabled' : 'disabled',
					},
				}
			: {}),
	};

	const diagnosticsRun = cacheDiagnostics.beginRequest({
		request,
		vscodeModelId: modelInfo.id,
		isThinkingModel,
		thinkingEffort,
		maxTokens,
		reasoningCacheSize,
		inputMessages: messages,
		resolvedMessages,
		visionModelId: visionResolution.visionModelId,
		visionCacheStats: visionResolution.stats as unknown as Record<string, unknown>,
	});

	return {
		client,
		request,
		isThinkingModel,
		totalRequestChars,
		trailingToolResultIds: collectTrailingToolResultIds(glmMessages),
		cacheDiagnostics: diagnosticsRun,
	};
}

function collectTrailingToolResultIds(
	messages: Record<string, unknown>[],
): string[] {
	const trailingToolResultIds: string[] = [];
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		if (message.role !== 'tool' || !message.tool_call_id) {
			break;
		}
		trailingToolResultIds.push(message.tool_call_id as string);
	}
	return trailingToolResultIds.reverse();
}

function clearStaleReasoningCache(
	messages: vscode.LanguageModelChatMessage[],
	reasoningCache: Map<string, { text: string; timestamp: number }>,
	cacheDiagnostics: CacheDiagnosticsRecorder,
): void {
	if (messages.length <= 2) {
		const removed = reasoningCache.size;
		pruneReasoningCache(reasoningCache, true);
		cacheDiagnostics.logReasoningCacheCleared(removed);
	}
}
