import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, inject, output, viewChild } from '@angular/core';

@Component({
    selector: 'app-publish-confirmation',
    imports: [],
    templateUrl: './publish-confirmation.html',
    styleUrl: './publish-confirmation.scss',
})
export class PublishConfirmation {
    readonly closed = output<void>();
    private readonly confirmationDialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmationDialog');
    private readonly document = inject(DOCUMENT);

    open(editor: HTMLDialogElement): void {
        const viewport = this.document.defaultView;
        if (!viewport) {
            return;
        }
        const confirmation = this.confirmationDialog().nativeElement;
        const position = editor.getBoundingClientRect();
        const paddingRight = parseFloat(viewport.getComputedStyle(editor).paddingRight);
        confirmation.style.setProperty('--editor-right', `${viewport.innerWidth - position.right + paddingRight}px`);
        confirmation.showModal();
    }

    close(): void {
        this.confirmationDialog().nativeElement.close();
    }
}
