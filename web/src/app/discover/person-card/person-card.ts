import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserCard } from '../../core/users/user';
import { plural } from '../../recipes/format';
import { tileClass } from '../../recipes/recipe';

/** Someone in Discover's results. The whole card links to their profile. */
@Component({
  selector: 'app-person-card',
  imports: [RouterLink],
  templateUrl: './person-card.html',
  styleUrl: './person-card.css',
})
export class PersonCard {
  readonly person = input.required<UserCard>();

  /** "she/her · 14 recipes", or just the count. */
  protected readonly line = computed(() => {
    const { pronouns, recipeCount } = this.person();
    return [pronouns, plural(recipeCount, 'recipe', 'recipes')].filter(Boolean).join(' · ');
  });

  protected readonly tileClass = tileClass;
}
