import { Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/** Focuses a screen's heading when it appears, so screen readers announce the new step. */
@Directive({
  selector: '[appFocusOnShow]',
  host: { tabindex: '-1' },
})
export class FocusOnShow {
  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender(() => element.nativeElement.focus());
  }
}
