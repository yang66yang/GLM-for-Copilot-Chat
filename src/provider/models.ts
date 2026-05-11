import * as vscode from 'vscode';
import { t } from '../i18n';
import type { ModelDefinition } from '../consts';

export function toChatInfo(
	m: ModelDefinition,
	hasApiKey: boolean,
): vscode.LanguageModelChatInformation {
	const detailKey = resolveDetailKey(m);
	const modelDetail = detailKey ? t(detailKey) : m.detail;
	return {
		id: m.id,
		name: m.name,
		family: m.family,
		version: m.version,
		detail: hasApiKey ? modelDetail : t('auth.apiKeyRequiredDetail'),
		tooltip: hasApiKey ? undefined : t('auth.apiKeyRequiredDetail'),
		maxInputTokens: m.maxInputTokens,
		maxOutputTokens: m.maxOutputTokens,
		isUserSelectable: true,
		capabilities: {
			toolCalling: m.capabilities.toolCalling,
			imageInput: m.capabilities.imageInput,
		},
		...(m.capabilities.thinking
			? { configurationSchema: buildThinkingEffortSchema() }
			: {}),
	} as vscode.LanguageModelChatInformation;
}

export function getConfiguredThinkingEffort(
	options: { [key: string]: unknown },
): 'none' | 'enabled' {
	const configuredEffort =
		(options.modelConfiguration as { reasoningEffort?: string })?.reasoningEffort ??
		(options.configuration as { reasoningEffort?: string })?.reasoningEffort;
	if (configuredEffort === 'none') {
		return 'none';
	}
	return 'enabled';
}

function buildThinkingEffortSchema() {
	return {
		properties: {
			reasoningEffort: {
				type: 'string',
				title: t('status.thinking'),
				enum: ['none', 'enabled'],
				enumItemLabels: [t('thinking.none'), t('thinking.enabled')],
				enumDescriptions: [t('thinking.none.desc'), t('thinking.enabled.desc')],
				default: 'enabled',
				group: 'navigation',
			},
		},
	};
}

function resolveDetailKey(m: ModelDefinition): string | undefined {
	const suffix = m.id.startsWith('glm-') ? m.id.slice('glm-'.length) : m.id;
	const key = `model.${suffix}.detail`;
	const translated = t(key);
	return translated !== key ? key : undefined;
}
