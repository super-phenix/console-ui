import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { GpuClass } from '@products/00_shared/models/compute/instance/instance';
import { ProductKaaS } from '@products/00_shared/models/product.model';
import { KaasService } from '@products/00_shared/services/kaas.service';
import { Organization, Project } from '@shared/models/data/organization';
import { StateService } from '@shared/services/state.service';
import { of } from 'rxjs';

import { KaasDetailsComponent } from './kaas-details.component';

const RTX: GpuClass = { id: 'nvidia-rtx-pro-6000-bse', displayName: 'NVIDIA RTX PRO 6000' };

function machineDeployment(name: string, gpus?: GpuClass[]) {
  return {
    machineDeployment: {
      metadata: { name, labels: { 'superphenix.net/resourceName': name } },
      spec: { clusterName: 'c', replicas: 1, template: { spec: { infrastructureRef: { name }, version: 'v1.35.0' } } },
      status: { availableReplicas: 1, readyReplicas: 1, replicas: 1, upToDateReplicas: 1 },
    },
    machineTemplate: {
      metadata: { name },
      dataVolumeTemplates: [],
      machineTemplate: {
        cpu: { cores: 2, sockets: 1, threads: 1 },
        memory: { guest: '4Gi' },
        preference: { name: '' },
        gpus,
      },
    },
  };
}

describe('KaasDetailsComponent', () => {
  let component: KaasDetailsComponent;
  let fixture: ComponentFixture<KaasDetailsComponent>;
  let kaasSvc: jasmine.SpyObj<KaasService>;

  beforeEach(async () => {
    kaasSvc = jasmine.createSpyObj<KaasService>('KaasService', ['get']);
    kaasSvc.get.and.returnValue(
      of({
        id: 'kaas-1',
        eid: 'kaas-eid-1',
        productName: 'cluster-1',
        codeAZ: 'az-1',
        gitops: 'false',
        cluster: {
          cluster: { metadata: { name: 'kaas-eid-1', labels: {} } },
          machineDeployments: [machineDeployment('a-gpu-pool', [RTX]), machineDeployment('b-cpu-pool')],
        },
      } as unknown as ProductKaaS)
    );

    await TestBed.configureTestingModule({
      imports: [KaasDetailsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: KaasService, useValue: kaasSvc },
        { provide: ActivatedRoute, useValue: { params: of({ az: 'az-1', id: 'kaas-eid-1' }), fragment: of(null) } },
      ],
    }).compileComponents();

    const stateSvc = TestBed.inject(StateService);
    stateSvc.organization.set({ id: 'org-1' } as unknown as Organization);
    stateSvc.project.set({ id: 'proj-1' } as unknown as Project);

    fixture = TestBed.createComponent(KaasDetailsComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show the GPU class of GPU node groups only', () => {
    const lines: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="kaas-group-gpu"]'));

    expect(lines.length).toBe(1);
    expect(lines[0].textContent).toContain('NVIDIA RTX PRO 6000');
  });
});
