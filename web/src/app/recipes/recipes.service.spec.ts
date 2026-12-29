import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RecipesService } from './recipes.service';

describe('RecipesService.search', () => {
  it('posts the term and page', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(RecipesService).search('miso', 2).subscribe();

    const req = http.expectOne('/api/v1/recipes/search');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ searchTerm: 'miso', page: 2, pageSize: 20 });
    http.verify();
  });
});
