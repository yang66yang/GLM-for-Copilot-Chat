import * as vscode from 'vscode';
import { safeStringify } from './json';
import { logger } from './logger';

export interface StreamCallbacks {
	onContent: (text: string) => void;
	onThinking: (text: string) => void;
	onToolCall: (toolCall: ToolCallResult) => void;
	onError: (error: Error) => void;
	onDone: () => void;
	onUsage?: (usage: UsageStats) => void;
}

export interface ToolCallResult {
	id: string;
	type: 'function';
	function: { name: string; arguments: string };
}

export interface UsageStats {
	prompt_tokens: number;
	completion_tokens: number;
	prompt_cache_hit_tokens?: number;
	prompt_cache_miss_tokens?: number;
}

export class ZhipuClient {
	constructor(
		private baseUrl: string,
		private apiKey: string,
	) {}

	async streamChatCompletion(
		request: Record<string, unknown>,
		callbacks: StreamCallbacks,
		cancellationToken?: vscode.CancellationToken,
	): Promise<void> {
		const controller = new AbortController();
		const cancelListener = cancellationToken?.onCancellationRequested(() => {
			controller.abort();
		});
		if (cancellationToken?.isCancellationRequested) {
			controller.abort();
		}

		try {
			let doneFired = false;
			const safeDone = () => {
				if (doneFired) return;
				doneFired = true;
				callbacks.onDone();
			};

			const requestBody = {
				...request,
				stream_options: { include_usage: true },
			};

			const response = await fetch(`${this.baseUrl}/chat/completions`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${this.apiKey}`,
				},
				body: safeStringify(requestBody),
				signal: controller.signal,
			});

			if (!response.ok) {
				const errorText = await response.text();
				let errorMessage: string;
				try {
					const errorJson = JSON.parse(errorText);
					errorMessage = errorJson.error?.message || errorJson.message || errorText;
				} catch {
					errorMessage = errorText;
				}
				throw new Error(`GLM API error (${response.status}): ${errorMessage}`);
			}

			if (!response.body) {
				throw new Error('No response body received');
			}

			const reader = response.body.getReader();
			const decoder = new TextDecoder();
			let buffer = '';
			const pendingToolCalls = new Map<number, ToolCallResult>();

			while (true) {
				if (cancellationToken?.isCancellationRequested) {
					controller.abort();
					return;
				}
				const { done, value } = await reader.read();
				if (done) {
					break;
				}
				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split('\n');
				buffer = lines.pop() || '';

				for (const line of lines) {
					const trimmed = line.trim();
					if (!trimmed || trimmed.startsWith(':')) {
						continue;
					}
					if (trimmed === 'data: [DONE]') {
						for (const tc of pendingToolCalls.values()) {
							callbacks.onToolCall(tc);
						}
						pendingToolCalls.clear();
						safeDone();
						return;
					}
					if (!trimmed.startsWith('data: ')) {
						continue;
					}
					const jsonStr = trimmed.slice(6);
					try {
						const chunk = JSON.parse(jsonStr);
						const choice = chunk.choices?.[0];

						if (chunk.usage && callbacks.onUsage) {
							callbacks.onUsage(chunk.usage);
						}

						if (!choice) {
							continue;
						}

						const reasoning = choice.delta.reasoning_content;
						if (reasoning) {
							callbacks.onThinking(reasoning);
						}

						if (choice.delta.content) {
							callbacks.onContent(choice.delta.content);
						}

						if (choice.delta.tool_calls) {
							for (const tc of choice.delta.tool_calls) {
								let pending = pendingToolCalls.get(tc.index);
								if (!pending && tc.id) {
									pending = {
										id: tc.id,
										type: 'function',
										function: { name: '', arguments: '' },
									};
									pendingToolCalls.set(tc.index, pending);
								}
								if (pending) {
									if (tc.function?.name) {
										pending.function.name += tc.function.name;
									}
									if (tc.function?.arguments) {
										pending.function.arguments += tc.function.arguments;
									}
								}
							}
						}

						if (
							choice.finish_reason === 'tool_calls' ||
							choice.finish_reason === 'stop'
						) {
							for (const tc of pendingToolCalls.values()) {
								callbacks.onToolCall(tc);
							}
							pendingToolCalls.clear();
						}
					} catch (e) {
						logger.error(
							'Failed to parse SSE chunk:',
							jsonStr.slice(0, 200),
							e,
						);
					}
				}
			}
			callbacks.onDone();
		} catch (error) {
			if (isAbortError(error) && cancellationToken?.isCancellationRequested) {
				return;
			}
			callbacks.onError(error instanceof Error ? error : new Error(String(error)));
		} finally {
			cancelListener?.dispose();
		}
	}
}

function isAbortError(error: unknown): boolean {
	return error instanceof Error && error.name === 'AbortError';
}
