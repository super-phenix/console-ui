import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { VPCService } from './vpc.service';

describe('VPCService', () => {
  let service: VPCService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(VPCService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should list the peering candidates of a VPC', () => {
    const next = jasmine.createSpy('next');
    service.listPeeringCandidates('org', 'project', 'par1', 'spx-vpc').subscribe(next);
    const req = http.expectOne(r => r.url.endsWith('/org/api/spx-ctrl/par1/project/vpc/spx-vpc/peering/candidates'));
    expect(req.request.method).toBe('GET');
    req.flush([]);
    expect(next).toHaveBeenCalledOnceWith([]);
  });
});
