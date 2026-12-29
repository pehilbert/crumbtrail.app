import { Component, input } from '@angular/core';

/** The lock that marks a private recipe. Decorative: say "Private" in text next to it. */
@Component({
  selector: 'ct-lock-icon',
  template: `
    <svg
      aria-hidden="true"
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <rect x="5" y="11" width="14" height="9" rx="2.5" />
      <path d="M8 11V8a4 4 0 018 0v3" />
    </svg>
  `,
  styles: ':host { display: inline-flex; }',
})
export class LockIcon {
  readonly size = input(16);
}
