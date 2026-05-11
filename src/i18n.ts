import * as vscode from 'vscode';

function isZh(): boolean {
	const lang = vscode.env.language.toLowerCase();
	return lang === 'zh-cn';
}

const zh: Record<string, string> = {
	// 模型描述
	'model.5.1.detail': '最强 GLM 模型',
	'model.5-turbo.detail': '快速高效',
	'model.4.7.detail': '深度推理',
	'model.4.5-air.detail': '轻量高性价比',
	// API Key
	'auth.apiKeyRequiredDetail': '请先配置 API Key',
	'auth.prompt': '请输入智谱 API Key。可前往 open.bigmodel.cn 获取。',
	'auth.placeholder': 'API Key...',
	'auth.emptyValidation': 'API Key 不能为空',
	'auth.saved': 'API Key 已安全保存。',
	'auth.removed': 'API Key 已移除。',
	'auth.notConfigured': 'API Key 未配置，请在命令面板运行 "GLM: 设置 API Key"。',
	// 思考模式
	'status.thinking': '思考模式',
	'thinking.none': '停用',
	'thinking.none.desc': '停用思考，响应更快',
	'thinking.enabled': '启用',
	'thinking.enabled.desc': '启用思考，适合复杂任务',
	// 视觉
	'vision.vendorLabel': '提供商：{0}',
	'vision.noModel': '当前环境中没有可用的非 GLM 视觉代理模型。',
	'vision.pickPlaceholder': '选择用于描述图片的模型 (默认 {0})',
	'vision.current': '当前',
	'vision.proxyUsing': '视觉代理：{0}',
	'vision.notFound': '未找到视觉模型 "{0}"',
	'vision.unavailable': '无可用视觉模型，图片已忽略。',
	'vision.proxyError': '视觉代理异常：',
	// 扩展
	'extension.activateFailed': 'GLM 激活失败，请运行 "GLM: 显示日志" 查看详情。',
	'extension.deactivateFailed': 'GLM 停用异常',
	'extension.welcomeFailed': '欢迎引导加载异常',
};

const en: Record<string, string> = {
	// Model descriptions
	'model.5.1.detail': 'Most capable GLM model',
	'model.5-turbo.detail': 'Fast, general-purpose model',
	'model.4.7.detail': 'Powerful reasoning model',
	'model.4.5-air.detail': 'Lightweight, cost-effective model',
	// API Key
	'auth.apiKeyRequiredDetail': 'Please run GLM: Set API Key to configure.',
	'auth.prompt': 'Enter your ZhiPu API key. Get one at open.bigmodel.cn.',
	'auth.placeholder': 'API Key...',
	'auth.emptyValidation': 'API key cannot be empty',
	'auth.saved': 'GLM API key saved.',
	'auth.removed': 'GLM API key removed.',
	'auth.notConfigured': 'GLM API key not configured. Run "GLM: Set API Key" from the Command Palette.',
	// Thinking
	'status.thinking': 'Thinking Mode',
	'thinking.none': 'None',
	'thinking.none.desc': 'Disable thinking for faster responses',
	'thinking.enabled': 'Enabled',
	'thinking.enabled.desc': 'Enable thinking for complex tasks',
	// Vision
	'vision.vendorLabel': 'vendor: {0}',
	'vision.noModel': 'No non-GLM vision proxy models are available in the current environment',
	'vision.pickPlaceholder': 'Select a model for image description (default: {0})',
	'vision.current': 'Current',
	'vision.proxyUsing': 'Vision proxy: {0}',
	'vision.notFound': 'Vision model "{0}" not found',
	'vision.unavailable': 'No vision models available, image(s) ignored',
	'vision.proxyError': 'Vision proxy error:',
	// Extension
	'extension.activateFailed': 'GLM failed to activate. Run "GLM: Show Logs" for details.',
	'extension.deactivateFailed': 'Failed to prepare GLM provider for deactivate',
	'extension.welcomeFailed': 'Failed to show GLM welcome prompt',
};

export function t(key: string, ...args: unknown[]): string {
	const dict = isZh() ? zh : en;
	let text = dict[key];
	if (text === undefined) {
		text = en[key];
	}
	if (text === undefined) {
		return key;
	}
	for (let i = 0; i < args.length; i++) {
		text = text.replaceAll(`{${i}}`, String(args[i]));
	}
	return text;
}
