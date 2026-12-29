import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RecipesService } from './recipes.service';

describe('RecipesService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('posts a search with the term and page', () => {
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(RecipesService).search('miso', 2).subscribe();

    const req = http.expectOne('/api/v1/recipes/search');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ searchTerm: 'miso', page: 2, pageSize: 20 });
    http.verify();
  });

  it('gets a page of the recipes someone shared', () => {
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(RecipesService).listByUser('u2', 3).subscribe();

    const req = http.expectOne('/api/v1/users/u2/recipes?page=3&pageSize=20');
    expect(req.request.method).toBe('GET');
    http.verify();
  });
});
