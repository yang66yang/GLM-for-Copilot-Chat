/**
 * 编译时常量，不依赖 VS Code 运行时。
 */

/** VS Code 配置节前缀 */
export const CONFIG_SECTION = 'glm-copilot';

/** SecretStorage 中存储 API Key 的键名 */
export const API_KEY_SECRET = 'glm-copilot.apiKey';

/** 记录欢迎引导是否已显示的 memento 键 */
export const WELCOME_SHOWN_KEY = 'glm-copilot.welcomeShown';

/** Walkthrough 贡献 ID */
export const WALKTHROUGH_ID = 'Vizards.glm-for-copilot#glmGettingStarted';

/** 视觉代理默认模型 ID */
export const DEFAULT_VISION_MODEL_ID = 'oswe-vscode-prime';

/** 视觉代理描述图片时使用的提示词 */
export const IMAGE_DESCRIPTION_PROMPT =
	'Describe the visual contents of this image in detail, including any text, objects, people, or context that would be relevant for understanding it. Focus on factual visual elements.';

/** 视觉代理失败时的回退文本 */
export const IMAGE_DESCRIPTION_UNAVAILABLE = '[Image Description unavailable]';

/** 推理缓存最大条目数 */
export const MAX_CACHE_SIZE = 200;

/** 模型定义 */
export interface ModelDefinition {
	id: string;
	name: string;
	family: string;
	version: string;
	detail?: string;
	maxInputTokens: number;
	maxOutputTokens: number;
	capabilities: {
		toolCalling: boolean;
		imageInput: boolean;
		thinking: boolean;
	};
	requiresThinkingParam: boolean;
}

/** 可用的智谱 GLM 模型 */
export const MODELS: readonly ModelDefinition[] = [
	{
		id: 'glm-5.1',
		name: 'GLM-5.1',
		family: 'glm',
		version: 'v5',
		detail: 'Most capable GLM model',
		maxInputTokens: 200_000,
		maxOutputTokens: 128_000,
		capabilities: {
			toolCalling: true,
			imageInput: true,
			thinking: true,
		},
		requiresThinkingParam: true,
	},
	{
		id: 'glm-5-turbo',
		name: 'GLM-5 Turbo',
		family: 'glm',
		version: 'v5',
		detail: 'Fast, general-purpose model',
		maxInputTokens: 200_000,
		maxOutputTokens: 128_000,
		capabilities: {
			toolCalling: true,
			imageInput: true,
			thinking: true,
		},
		requiresThinkingParam: true,
	},
	{
		id: 'glm-4.7',
		name: 'GLM-4.7',
		family: 'glm',
		version: 'v4',
		detail: 'Powerful reasoning model',
		maxInputTokens: 200_000,
		maxOutputTokens: 128_000,
		capabilities: {
			toolCalling: true,
			imageInput: true,
			thinking: true,
		},
		requiresThinkingParam: true,
	},
	{
		id: 'glm-4.5-air',
		name: 'GLM-4.5 Air',
		family: 'glm',
		version: 'v4',
		detail: 'Lightweight, cost-effective model',
		maxInputTokens: 128_000,
		maxOutputTokens: 96_000,
		capabilities: {
			toolCalling: true,
			imageInput: true,
			thinking: true,
		},
		requiresThinkingParam: true,
	},
];
