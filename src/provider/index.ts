import * as vscode from 'vscode';
import { AuthManager } from '../auth';
import { createCacheDiagnosticsRecorder, type CacheDiagnosticsRecorder } from './diagnostics';
import { toChatInfo } from './models';
import { prepareChatRequest } from './request';
import { streamChatCompletion } from './stream';
import { estimateTokenCount } from './tokens';
import { createVisionModelGetter, setVisionProxyModel } from './vision';
import { MODELS } from '../consts';
import { t } from '../i18n';
import { logger } from '../logger';

export class GlmChatProvider {
	private authManager: AuthManager;
	private onDidChangeLanguageModelChatInformationEmitter =
		new vscode.EventEmitter<void>();
	private isActive = true;
	onDidChangeLanguageModelChatInformation =
		this.onDidChangeLanguageModelChatInformationEmitter.event;

	private reasoningCache = new Map<
		string,
		{ text: string; timestamp: number }
	>();
	private cacheDiagnostics: CacheDiagnosticsRecorder =
		createCacheDiagnosticsRecorder();

	private vision = createVisionModelGetter();

	private charsPerToken = 4.0;

	constructor(context: vscode.ExtensionContext) {
		this.authManager = new AuthManager(context);

		context.subscriptions.push(
			this.onDidChangeLanguageModelChatInformationEmitter,

			vscode.workspace.onDidChangeConfiguration((e) => {
				if (e.affectsConfiguration('glm-copilot.apiKey')) {
					this.onDidChangeLanguageModelChatInformationEmitter.fire();
				}
				if (e.affectsConfiguration('glm-copilot.visionModel')) {
					this.vision.reset();
				}
			}),

			context.secrets.onDidChange((e) => {
				if (e.key === 'glm-copilot.apiKey') {
					this.onDidChangeLanguageModelChatInformationEmitter.fire();
				}
			}),
		);
	}

	async configureApiKey(): Promise<void> {
		const saved = await this.authManager.promptForApiKey();
		if (saved) {
			this.onDidChangeLanguageModelChatInformationEmitter.fire();
		}
	}

	async clearApiKey(): Promise<void> {
		await this.authManager.deleteApiKey();
		this.onDidChangeLanguageModelChatInformationEmitter.fire();
		vscode.window.showInformationMessage(t('auth.removed'));
	}

	async hasApiKey(): Promise<boolean> {
		return this.authManager.hasApiKey();
	}

	refreshModelPicker(): void {
		this.onDidChangeLanguageModelChatInformationEmitter.fire();
	}

	async prepareForDeactivate(): Promise<void> {
		this.isActive = false;
		this.onDidChangeLanguageModelChatInformationEmitter.fire();
		try {
			await vscode.lm.selectChatModels({ vendor: 'zhipu' });
		} catch (error) {
			logger.warn('Failed to refresh GLM models during deactivate', error);
		}
	}

	async setVisionProxyModel(): Promise<void> {
		await setVisionProxyModel();
	}

	async provideLanguageModelChatInformation(
		_options: unknown,
		_token: vscode.CancellationToken,
	): Promise<vscode.LanguageModelChatInformation[]> {
		if (!this.isActive) {
			return [];
		}
		const hasKey = await this.authManager.hasApiKey();
		return MODELS.map((model) => toChatInfo(model, hasKey));
	}

	async provideLanguageModelChatResponse(
		modelInfo: vscode.LanguageModelChatInformation,
		messages: readonly vscode.LanguageModelChatRequestMessage[],
		options: vscode.LanguageModelChatRequestOptions & { [key: string]: unknown },
		progress: vscode.Progress<unknown>,
		token: vscode.CancellationToken,
	): Promise<void> {
		const prepared = await prepareChatRequest({
			authManager: this.authManager,
			modelInfo,
			messages: messages as vscode.LanguageModelChatMessage[],
			options,
			token,
			reasoningCache: this.reasoningCache,
			cacheDiagnostics: this.cacheDiagnostics,
			getVisionModel: () => this.vision.get(),
		});
		return streamChatCompletion({
			prepared,
			progress: progress as vscode.Progress<vscode.LanguageModelTextPart>,
			token,
			reasoningCache: this.reasoningCache,
			getCharsPerToken: () => this.charsPerToken,
			setCharsPerToken: (charsPerToken) => {
				this.charsPerToken = charsPerToken;
			},
		});
	}

	async provideTokenCount(
		_modelInfo: vscode.LanguageModelChatInformation,
		text: string | vscode.LanguageModelChatMessage,
		_token: vscode.CancellationToken,
	): Promise<number> {
		return estimateTokenCount(text, this.charsPerToken);
	}
}
