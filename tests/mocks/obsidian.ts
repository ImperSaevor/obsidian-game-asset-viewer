export class Notice {
	constructor(_message: string) {}
}

export class Menu {
	addItem(_cb: (item: { setTitle: (t: string) => unknown; setIcon: (i: string) => unknown; onClick: (fn: () => void) => unknown }) => unknown) {}
	addSeparator() {}
}
