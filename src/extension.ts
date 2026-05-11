import * as vscode from 'vscode';
import { getDebugLoggingEnabled } from './config';
import { WALKTHROUGH_ID, WELCOME_SHOWN_KEY } from './consts';
import { t } from './i18n';
import { logger } from './logger';
import { GlmChatProvider } from './provider';

let activeProvider: GlmChatProvider | undefined;

export function activate(context: vscode.ExtensionContext): void {
	logger.info(
		`Activating extension version=${context.extension.packageJSON.version}` +
			` debug=${getDebugLoggingEnabled()}`,
	);

	context.subscriptions.push(
		vscode.commands.registerCommand('glm-copilot.showLogs', () => logger.show()),
		vscode.commands.registerCommand('glm-copilot.getApiKey', () =>
			vscode.env.openExternal(
				vscode.Uri.parse('https://open.bigmodel.cn/usercenter/apikeys'),
			),
		),
		vscode.commands.registerCommand('glm-copilot.openSettings', () =>
			vscode.commands.executeCommand('workbench.action.openSettings', 'glm-copilot'),
		),
	);

	try {
		const provider = new GlmChatProvider(context);
		activeProvider = provider;

		context.subscriptions.push(
			vscode.commands.registerCommand('glm-copilot.setApiKey', () =>
				provider.configureApiKey(),
			),
			vscode.commands.registerCommand('glm-copilot.clearApiKey', () =>
				provider.clearApiKey(),
			),
			vscode.commands.registerCommand('glm-copilot.setVisionModel', () =>
				provider.setVisionProxyModel(),
			),
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			vscode.lm.registerLanguageModelChatProvider('zhipu', provider as any),
		);

		provider.refreshModelPicker();

		void showWelcomeIfNeeded(context, provider).catch((error) => {
			logger.warn(t('extension.welcomeFailed'), error);
		});

		logger.info(
			`Extension activated version=${context.extension.packageJSON.version}`,
		);
	} catch (error) {
		activeProvider = undefined;
		logger.error('Failed to activate GLM extension', error);
		void vscode.window.showErrorMessage(t('extension.activateFailed'));
		throw error;
	}
}

async function showWelcomeIfNeeded(
	context: vscode.ExtensionContext,
	provider: GlmChatProvider,
): Promise<void> {
	if (context.globalState.get(WELCOME_SHOWN_KEY)) {
		return;
	}
	if (await provider.hasApiKey()) {
		await context.globalState.update(WELCOME_SHOWN_KEY, true);
		return;
	}
	await vscode.commands.executeCommand(
		'workbench.action.openWalkthrough',
		WALKTHROUGH_ID,
		false,
	);
	await context.globalState.update(WELCOME_SHOWN_KEY, true);
}

export async function deactivate(): Promise<void> {
	try {
		await activeProvider?.prepareForDeactivate();
	} catch (error) {
		logger.warn(t('extension.deactivateFailed'), error);
	} finally {
		activeProvider = undefined;
		logger.info('Extension deactivated');
		logger.dispose();
	}
}
