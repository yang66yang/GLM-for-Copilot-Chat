import * as vscode from 'vscode';
import { safeStringify } from '../json';
import { createPostToolReasoningKey, createToolReasoningKey } from './cache';

export function convertMessages(
	messages: vscode.LanguageModelChatMessage[],
	isThinkingModel: boolean,
	reasoningCache: Map<string, { text: string; timestamp: number }>,
): Record<string, unknown>[] {
	const result: Record<string, unknown>[] = [];
	let recentToolResultIds: string[] = [];

	for (const message of messages) {
		const role = mapRole(message.role);
		let content = '';
		const toolCalls: unknown[] = [];
		const toolResults: { callId: string; content: string }[] = [];

		for (const part of message.content) {
			if (part instanceof vscode.LanguageModelTextPart) {
				content += part.value;
			} else if (part instanceof vscode.LanguageModelToolCallPart) {
				toolCalls.push({
					id: part.callId,
					type: 'function',
					function: {
						name: part.name,
						arguments: safeStringify(part.input),
					},
				});
			} else if (part instanceof vscode.LanguageModelToolResultPart) {
				let toolContent = '';
				for (const item of part.content) {
					if (item instanceof vscode.LanguageModelTextPart) {
						toolContent += item.value;
					}
				}
				toolResults.push({
					callId: part.callId,
					content: toolContent || safeStringify(part.content),
				});
			}
		}

		if (role === 'assistant') {
			let reasoningContent: string | undefined;
			if (isThinkingModel && toolCalls.length > 0) {
				for (const tc of toolCalls) {
					const typedTc = tc as { id: string };
					const cached =
						reasoningCache.get(createToolReasoningKey(typedTc.id)) ??
						reasoningCache.get(typedTc.id);
					if (cached) {
						reasoningContent = cached.text;
						break;
					}
				}
			} else if (isThinkingModel && recentToolResultIds.length > 0) {
				reasoningContent = reasoningCache.get(
					createPostToolReasoningKey(recentToolResultIds),
				)?.text;
			}

			if (content || toolCalls.length > 0) {
				const msg: Record<string, unknown> = {
					role: 'assistant',
					content: content || '',
				};
				if (toolCalls.length > 0) {
					msg.tool_calls = toolCalls;
				}
				if (isThinkingModel) {
					msg.reasoning_content = reasoningContent || '';
				}
				result.push(msg);
				recentToolResultIds = [];
			}
		} else {
			if (content) {
				recentToolResultIds = [];
				result.push({
					role: role,
					content: content,
				});
			} else if (toolResults.length === 0) {
				recentToolResultIds = [];
			}
		}

		for (const tr of toolResults) {
			result.push({
				role: 'tool',
				content: tr.content,
				tool_call_id: tr.callId,
			});
			recentToolResultIds.push(tr.callId);
		}
	}
	return result;
}

function mapRole(
	role: vscode.LanguageModelChatMessageRole,
): 'user' | 'assistant' {
	switch (role) {
		case vscode.LanguageModelChatMessageRole.User:
			return 'user';
		case vscode.LanguageModelChatMessageRole.Assistant:
			return 'assistant';
		default:
			return 'user';
	}
}

export function convertTools(
	tools: readonly vscode.LanguageModelChatTool[] | undefined,
): unknown[] | undefined {
	if (!tools || tools.length === 0) {
		return undefined;
	}
	return tools.map((tool) => ({
		type: 'function',
		function: {
			name: tool.name,
			description: tool.description,
			parameters: tool.inputSchema,
		},
	}));
}

export function countMessageChars(
	messages: Record<string, unknown>[],
): number {
	let total = 0;
	for (const msg of messages) {
		total += (msg.content as string)?.length ?? 0;
		total += (msg.reasoning_content as string)?.length ?? 0;
		if (msg.tool_calls) {
			for (const tc of msg.tool_calls as {
				function: { name: string; arguments: string };
			}[]) {
				total += tc.function?.name?.length ?? 0;
				total += tc.function?.arguments?.length ?? 0;
			}
		}
	}
	return total;
}
