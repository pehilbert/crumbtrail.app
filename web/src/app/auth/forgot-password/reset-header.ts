import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** The back button and step indicator at the top of each reset step. */
@Component({
  selector: 'app-reset-header',
  imports: [RouterLink],
  template: `
    <a
      class="ct-icon-btn"
      [routerLink]="backLink()"
      [replaceUrl]="replaceUrl()"
      [attr.aria-label]="backLabel()"
    >
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M15 18l-6-6 6-6" />
      </svg>
    </a>
    <div class="progress">
      <span class="label">Step {{ step() }} of 3</span>
      <div class="bars" aria-hidden="true">
        @for (bar of bars; track bar) {
          <div class="bar" [class.bar--on]="bar <= step()"></div>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--space-4) var(--space-4) 0;
    }

    .progress {
      display: flex;
      align-items: center;
      gap: 10px;
      padding-right: var(--space-2);
    }

    .label {
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.6px;
      text-transform: uppercase;
      color: var(--cocoa-muted);
    }

    .bars {
      display: flex;
      gap: var(--space-1);
    }

    .bar {
      width: 22px;
      height: 6px;
      border-radius: var(--radius-pill);
      background: var(--cream-200);
    }

    .bar--on {
      background: var(--butter);
    }
  `,
})
export class ResetHeader {
  readonly step = input.required<1 | 2 | 3>();
  readonly backLink = input.required<string>();
  readonly backLabel = input('Back');
  readonly replaceUrl = input(false);
  protected readonly bars = [1, 2, 3];
}
