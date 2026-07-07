import { Notice } from 'obsidian';

interface OpenDialogResult {
	canceled: boolean;
	filePaths?: string[];
}

interface ElectronDialog {
	showOpenDialog(options: OpenDialogOptions): Promise<OpenDialogResult>;
}

interface OpenDialogOptions {
	title?: string;
	defaultPath?: string;
	properties?: Array<'openFile' | 'openDirectory' | 'multiSelections'>;
	filters?: Array<{ name: string; extensions: string[] }>;
}

function getElectronDialog(): ElectronDialog | null {
	try {
		const runtimeRequire = (window as Window & { require?: NodeRequire }).require;
		if (!runtimeRequire) return null;

		const electron = runtimeRequire('electron') as {
			remote?: { dialog?: ElectronDialog };
			dialog?: ElectronDialog;
		};
		return electron.remote?.dialog ?? electron.dialog ?? null;
	} catch {
		return null;
	}
}

export async function browseFolder(title: string, defaultPath?: string): Promise<string | null> {
	const dialog = getElectronDialog();
	if (!dialog?.showOpenDialog) {
		new Notice('Explorateur de dossiers indisponible. Saisissez le chemin manuellement.');
		return null;
	}

	try {
		const result = await dialog.showOpenDialog({
			title,
			defaultPath: defaultPath || undefined,
			properties: ['openDirectory'],
		});
		if (result.canceled || !result.filePaths?.length) return null;
		return result.filePaths[0];
	} catch {
		new Notice('Explorateur de dossiers indisponible. Saisissez le chemin manuellement.');
		return null;
	}
}

export async function browseFile(
	title: string,
	defaultPath?: string,
	filters?: Array<{ name: string; extensions: string[] }>,
): Promise<string | null> {
	const dialog = getElectronDialog();
	if (!dialog?.showOpenDialog) {
		new Notice('Explorateur de fichiers indisponible. Saisissez le chemin manuellement.');
		return null;
	}

	try {
		const result = await dialog.showOpenDialog({
			title,
			defaultPath: defaultPath || undefined,
			properties: ['openFile'],
			filters,
		});
		if (result.canceled || !result.filePaths?.length) return null;
		return result.filePaths[0];
	} catch {
		new Notice('Explorateur de fichiers indisponible. Saisissez le chemin manuellement.');
		return null;
	}
}
