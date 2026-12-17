import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CONTROLLER_PATH, environment, HTTP_PROTOCOL } from '@env/environment';

import { DBaaSService } from './dbaas.service';

describe('DBaaSService', () => {
  let service: DBaaSService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DBaaSService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('requests the PostgreSQL versions of the AZ', () => {
    let versions: string[] | undefined;
    service.getPostgresVersions('org1', 'proj1', 'az1').subscribe(v => (versions = v));

    const req = httpMock.expectOne(
      `${HTTP_PROTOCOL}${environment.apiUrl}/org1${CONTROLLER_PATH}/az1/proj1/dbaas/postgres-versions`
    );
    expect(req.request.method).toBe('GET');
    req.flush(['18.4', '17.11']);

    expect(versions).toEqual(['18.4', '17.11']);
  });
});
