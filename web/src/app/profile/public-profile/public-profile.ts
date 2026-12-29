import { HttpErrorResponse } from '@angular/common/http';
import { Location } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { cameFrom } from '../../core/came-from';
import { PublicProfile } from '../../core/users/user';
import { UsersService } from '../../core/users/users.service';
import { formatMinutes } from '../../recipes/format';
import { RecipeCard, tileClass } from '../../recipes/recipe';
import { RecipesService } from '../../recipes/recipes.service';
import { Loaded, Pager, hasMore } from '../../ui/show-more/pager';
import { ShowMore } from '../../ui/show-more/show-more';
import { VerifiedTag } from '../../ui/verified-tag';
import { formatJoined } from '../joined';

type State =
  | { status: 'loading' }
  | { status: 'ready'; profile: PublicProfile }
  | { status: 'missing' }
  | { status: 'error' };

/** Someone's profile and the recipes they've shared, as everyone sees it. */
@Component({
  selector: 'app-public-profile',
  imports: [RouterLink, ShowMore, VerifiedTag],
  providers: [Pager],
  templateUrl: './public-profile.html',
  styleUrl: './public-profile.css',
})
export class PublicProfilePage {
  private readonly users = inject(UsersService);
  private readonly recipesService = inject(RecipesService);
  private readonly location = inject(Location);
  private readonly pager = inject(Pager);

  /** Whether a link in the app opened this page. Then "Back" goes back there. */
  protected readonly from = cameFrom(this.location);

  /** From the route's `:id`. */
  readonly id = input.required<string>();

  /** Stand-ins shown while the recipes load. */
  protected readonly placeholders = [1, 2, 3, 4];

  protected readonly state = toSignal(
    toObservable(this.id).pipe(
      switchMap((id) =>
        this.users.get(id).pipe(
          map((profile): State => ({ status: 'ready', profile })),
          catchError((err) =>
            of<State>({
              status:
                err instanceof HttpErrorResponse && (err.status === 404 || err.status === 400)
                  ? 'missing'
                  : 'error',
            }),
          ),
          startWith<State>({ status: 'loading' }),
        ),
      ),
    ),
    { initialValue: { status: 'loading' } as State },
  );
  protected readonly profile = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.profile : null;
  });

  /** Loads alongside the profile. `undefined` while loading, `null` if it failed. */
  protected readonly recipes = toSignal(
    toObservable(this.id).pipe(
      switchMap((id) =>
        this.pager
          .pages(
            (page) => this.recipesService.listByUser(id, page),
            (page) => page.recipes,
          )
          .pipe(
            catchError(() => of(null)),
            startWith<Loaded<RecipeCard> | null | undefined>(undefined),
          ),
      ),
    ),
  );
  protected readonly hasMore = computed(() => hasMore(this.recipes() ?? null));

  protected readonly tileClass = tileClass;
  protected readonly formatMinutes = formatMinutes;
  protected readonly formatJoined = formatJoined;

  protected back(): void {
    this.location.back();
  }
}
