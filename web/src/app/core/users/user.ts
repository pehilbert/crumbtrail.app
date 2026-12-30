import { ApiPage } from '../api';

/** A user's public profile. */
export interface PublicProfile {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  pronouns: string | null;
  joinDate: Date;
  /** The user controls this email address. It doesn't mean anyone checked who they are. */
  emailVerified: boolean;
}

/** The private profile, only ever returned to the user themselves. */
export interface PrivateProfile extends PublicProfile {
  email: string;
}

/** PATCH /users/{id}: omitted fields stay unchanged, and `pronouns: null` clears them. */
export interface ProfileUpdate {
  username?: string;
  firstName?: string;
  lastName?: string;
  pronouns?: string | null;
}

/** One result from POST /users/search: only what a card needs, so there are no dates. */
export interface UserCard {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  pronouns: string | null;
  /** How many recipes they've shared. */
  recipeCount: number;
  /** The newest 3 of those, newest first. */
  recentRecipes: { id: string; title: string }[];
}

/** One page of POST /users/search. */
export interface UserSearchPage extends ApiPage {
  users: UserCard[];
}

/** The profiles as the API sends them, with ISO date strings. */
export type PublicProfileDto = Omit<PublicProfile, 'joinDate'> & { joinDate: string };
export type PrivateProfileDto = Omit<PrivateProfile, 'joinDate'> & { joinDate: string };

export function toPublicProfile(dto: PublicProfileDto): PublicProfile {
  return { ...dto, joinDate: new Date(dto.joinDate) };
}

export function toPrivateProfile(dto: PrivateProfileDto): PrivateProfile {
  return { ...dto, joinDate: new Date(dto.joinDate) };
}

/**
 * Username rules: 3-30 letters, digits, "_" and "." only (the API's rules), and lowercase
 * (enforced here; the API matches usernames case-insensitively).
 */
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,30}$/;
