/** Active le glisser-déposer d'un contenu markdown vers les notes Obsidian. */
export function setupTreeNodeDrag(row: HTMLElement, markdown: string): void {
	row.setAttr('draggable', 'true');
	row.addClass('av-tree-draggable');
	row.addEventListener('dragstart', (event: DragEvent) => {
		if (!event.dataTransfer) return;
		event.dataTransfer.setData('text/plain', markdown);
		event.dataTransfer.effectAllowed = 'copy';
		event.stopPropagation();
	});
}
