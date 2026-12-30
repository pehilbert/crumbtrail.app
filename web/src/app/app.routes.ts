import { Routes } from '@angular/router';
import { passwordResetRoute } from './auth/forgot-password/password-reset.routes';
import { HOME_URL, signedInGuard, signedOutGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Log in · crumbtrail',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./auth/login/login').then((m) => m.Login),
  },
  {
    path: 'register',
    title: 'Create account · crumbtrail',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./auth/register/register').then((m) => m.Register),
  },
  passwordResetRoute,
  {
    // No guard: the link must work signed out, and a signed-in user mustn't be sent away
    // before it has been checked.
    path: 'verify',
    title: 'Verify email · crumbtrail',
    loadComponent: () => import('./auth/verify/verify').then((m) => m.Verify),
  },
  {
    // The shell is open to guests. Only the pages outside the guarded group are.
    path: '',
    loadComponent: () => import('./shell/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        canActivateChild: [signedInGuard],
        children: [
          { path: '', pathMatch: 'full', redirectTo: HOME_URL.slice(1) },
          {
            path: 'profile',
            title: 'Profile · crumbtrail',
            loadComponent: () => import('./profile/profile/profile').then((m) => m.Profile),
          },
          {
            path: 'profile/edit',
            title: 'Edit profile · crumbtrail',
            data: { hideTabBar: true },
            loadComponent: () =>
              import('./profile/edit-profile/edit-profile').then((m) => m.EditProfile),
          },
          {
            path: 'recipes',
            title: 'My recipes · crumbtrail',
            loadComponent: () => import('./recipes/library/library').then((m) => m.Library),
          },
          {
            path: 'recipes/new',
            title: 'New recipe · crumbtrail',
            data: { hideTabBar: true },
            loadComponent: () =>
              import('./recipes/recipe-form/recipe-form').then((m) => m.RecipeForm),
          },
          {
            path: 'recipes/:id/edit',
            title: 'Edit recipe · crumbtrail',
            data: { hideTabBar: true },
            loadComponent: () =>
              import('./recipes/recipe-form/recipe-form').then((m) => m.RecipeForm),
          },
          {
            path: 'recipes/:id/journal/new',
            title: 'New journal entry · crumbtrail',
            data: { hideTabBar: true },
            loadComponent: () =>
              import('./journals/journal-form/journal-form').then((m) => m.JournalForm),
          },
          {
            path: 'recipes/:id/journal/:entryId/edit',
            title: 'Edit journal entry · crumbtrail',
            data: { hideTabBar: true },
            loadComponent: () =>
              import('./journals/journal-form/journal-form').then((m) => m.JournalForm),
          },
          {
            path: 'journal',
            title: 'Journal · crumbtrail',
            loadComponent: () =>
              import('./journals/journal-picker/journal-picker').then((m) => m.JournalPicker),
          },
        ],
      },
      // For guests too. These come after the group, so "recipes/new" isn't read as an id.
      {
        path: 'discover',
        title: 'Discover · crumbtrail',
        loadComponent: () => import('./discover/discover').then((m) => m.Discover),
      },
      {
        path: 'recipes/:id',
        title: 'Recipe · crumbtrail',
        loadComponent: () => import('./recipes/recipe-view/recipe-view').then((m) => m.RecipeView),
      },
      {
        path: 'users/:id',
        title: 'Profile · crumbtrail',
        loadComponent: () =>
          import('./profile/public-profile/public-profile').then((m) => m.PublicProfilePage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
