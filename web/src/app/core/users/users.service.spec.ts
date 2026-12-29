import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PublicProfile } from './user';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let http: HttpTestingController;
  let users: UsersService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    users = TestBed.inject(UsersService);
  });

  afterEach(() => http.verify());

  it('gets a public profile and converts its date', () => {
    let profile: PublicProfile | undefined;
    users.get('a/b').subscribe((result) => (profile = result));
    const req = http.expectOne('/api/v1/users/a%2Fb');
    expect(req.request.method).toBe('GET');
    req.flush({ id: 'a/b', username: 'minaeats', joinDate: '2026-11-14T12:00:00.000Z' });
    expect(profile!.joinDate).toEqual(new Date('2026-11-14T12:00:00.000Z'));
  });

  it('posts a search with the term and page', () => {
    users.search('mina', 2).subscribe();
    const req = http.expectOne('/api/v1/users/search');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ searchTerm: 'mina', page: 2, pageSize: 20 });
  });
});
