import { Component } from '@angular/core';

/**
 * The "email verified" pill beside a username. It says "email" because it only means the person
 * controls that address, not that anyone checked who they are.
 */
@Component({
  selector: 'ct-verified-tag',
  template: `
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M5 13l4.5 4.5L19 7.5" />
    </svg>
    email verified
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      padding: 3px 10px 3px 7px;
      border-radius: var(--radius-pill);
      background: var(--tile-sage);
      font-size: 14px;
    }
  `,
})
export class VerifiedTag {}
