import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE, PAGE_SIZE } from '../api';
import {
  PrivateProfile,
  PrivateProfileDto,
  ProfileUpdate,
  PublicProfile,
  PublicProfileDto,
  UserSearchPage,
  toPrivateProfile,
  toPublicProfile,
} from './user';

/**
 * Other people's public profiles, and changes to the signed-in user's account. Registration and
 * loading the current user belong to `AuthService`.
 */
@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly http = inject(HttpClient);

  /** The signed-in user's current profile, for refreshing the copy `AuthService` caches. */
  me(): Observable<PrivateProfile> {
    return this.http.get<PrivateProfileDto>(`${API_BASE}/users/me`).pipe(map(toPrivateProfile));
  }

  /** Someone's public profile. 404 if they don't exist or left. */
  get(id: string): Observable<PublicProfile> {
    return this.http
      .get<PublicProfileDto>(`${API_BASE}/users/${encodeURIComponent(id)}`)
      .pipe(map(toPublicProfile));
  }

  /** Other people whose name or username matches, best match first. */
  search(searchTerm: string, page: number): Observable<UserSearchPage> {
    return this.http.post<UserSearchPage>(`${API_BASE}/users/search`, {
      searchTerm,
      page,
      pageSize: PAGE_SIZE,
    });
  }

  update(id: string, changes: ProfileUpdate): Observable<PrivateProfile> {
    return this.http
      .patch<PrivateProfileDto>(`${API_BASE}/users/${encodeURIComponent(id)}`, changes)
      .pipe(map(toPrivateProfile));
  }

  /** Soft-deletes the account. The API ends every session and clears the refresh cookie. */
  deactivate(id: string): Observable<void> {
    return this.http
      .delete(`${API_BASE}/users/${encodeURIComponent(id)}`, { withCredentials: true })
      .pipe(map(() => undefined));
  }
}
