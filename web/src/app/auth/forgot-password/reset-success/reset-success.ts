import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FocusOnShow } from '../../../ui/focus-on-show';

/** Shown after the password is changed. */
@Component({
  selector: 'app-reset-success',
  imports: [RouterLink, FocusOnShow],
  templateUrl: './reset-success.html',
  styleUrls: ['../reset.css', './reset-success.css'],
})
export class ResetSuccess {}
