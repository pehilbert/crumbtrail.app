import { Component, inject, input } from '@angular/core';
import { Pager } from './pager';

/**
 * The "Show more" button under a paged list, with its loading and error states. It works the
 * `Pager` provided by the component it's in, which decides when to show it.
 */
@Component({
  selector: 'ct-show-more',
  template: `
    @if (pager.error(); as message) {
      <p class="ct-alert" role="alert">{{ message }}</p>
    }
    <button
      type="button"
      class="ct-btn ct-btn--outline"
      [disabled]="pager.loading() || disabled()"
      (click)="pager.showMore()"
    >
      {{ pager.loading() ? 'Loading…' : 'Show more' }}
    </button>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding: var(--space-4) var(--space-4) 0;
    }

    @media (min-width: 768px) {
      :host {
        align-items: center;
        margin-top: var(--space-4);
        padding-inline: 0;
      }

      button {
        min-width: 220px;
      }
    }
  `,
})
export class ShowMore {
  protected readonly pager = inject(Pager);

  /** Off for a reason of the page's own, such as a new search on its way. */
  readonly disabled = input(false);
}
