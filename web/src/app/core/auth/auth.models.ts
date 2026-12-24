/** Returned by login, registration and refresh. */
export interface AuthResponse {
  id: string;
  accessToken: string;
}

/** POST /auth/login */
export interface LoginRequest {
  /** An email if it contains "@", otherwise a username. */
  login: string;
  password: string;
}

/** POST /users */
export interface RegisterRequest {
  username: string;
  password: string;
  firstName: string;
  lastName: string;
  pronouns: string | null;
  email: string;
}

export interface RequestCodeRequest {
  email: string;
}

export interface PresentCodeRequest {
  email: string;
  /** Exactly 6 digits. */
  code: string;
}

export interface PresentCodeResponse {
  id: string;
  /** Only good for `reset-password`. It is not an access token. */
  resetToken: string;
}

export interface ResetPasswordRequest {
  password: string;
}

/** POST /auth/request-email-verification */
export interface RequestEmailVerificationRequest {
  email: string;
}
