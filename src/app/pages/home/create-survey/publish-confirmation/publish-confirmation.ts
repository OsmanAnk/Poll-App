import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, inject, OnDestroy, output, viewChild } from '@angular/core';

const publishConfirmationDurationMs = 3_000;

@Component({
    selector: 'app-publish-confirmation',
    imports: [],
    templateUrl: './publish-confirmation.html',
    styleUrl: './publish-confirmation.scss',
})
export class PublishConfirmation implements OnDestroy {
    readonly closed = output<void>();
    private readonly confirmationDialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmationDialog');
    private readonly document = inject(DOCUMENT);
    private closeTimer: ReturnType<typeof setTimeout> | undefined;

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
        this.closeTimer = setTimeout(() => this.closed.emit(), publishConfirmationDurationMs);
    }

    close(): void {
        clearTimeout(this.closeTimer);
        this.closeTimer = undefined;
        this.confirmationDialog().nativeElement.close();
    }

    ngOnDestroy(): void {
        clearTimeout(this.closeTimer);
    }
}
