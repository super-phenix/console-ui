import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { KaasService } from '@products/00_shared/services/kaas.service';
import { Organization, Project } from '@shared/models/data/organization';
import { StateService } from '@shared/services/state.service';
import { of, throwError } from 'rxjs';
import { GpuClass, NO_GPU } from '@products/00_shared/models/compute/instance/instance';
import { CreateKaaS } from '@products/00_shared/models/paas/kaas/kaas';
import { DiskService } from '@products/00_shared/services/disk.service';
import { InstanceService } from '@products/00_shared/services/instance.service';
import { SubnetService } from '@products/00_shared/services/subnet.service';

import { KaasCreateComponent } from './kaas-create.component';

const RTX: GpuClass = { id: 'nvidia-rtx-pro-6000-bse', displayName: 'NVIDIA RTX PRO 6000' };

describe('KaasCreateComponent', () => {
  let component: KaasCreateComponent;
  let fixture: ComponentFixture<KaasCreateComponent>;
  let kaasSvc: jasmine.SpyObj<KaasService>;
  let instanceSvc: jasmine.SpyObj<InstanceService>;

  const versionsByAz: Record<string, string[]> = {
    az1: ['v1.36.3', 'v1.35.5'],
    az2: ['v1.34.8'],
    'az-gpu': ['v1.35.0'],
    empty: [],
  };

  beforeEach(async () => {
    kaasSvc = jasmine.createSpyObj<KaasService>('KaasService', ['create', 'getKubeVersions']);
    kaasSvc.create.and.returnValue(of({ eid: 'kaas-eid-1' }));
    kaasSvc.getKubeVersions.and.callFake((_org: string, _project: string, az: string) =>
      az in versionsByAz ? of(versionsByAz[az]) : throwError(() => new Error('409'))
    );
    instanceSvc = jasmine.createSpyObj<InstanceService>('InstanceService', ['listGpuClasses']);
    instanceSvc.listGpuClasses.and.callFake((_org: string, _prj: string, az: string) =>
      of(az === 'az-gpu' ? [RTX] : [])
    );

    await TestBed.configureTestingModule({
      imports: [KaasCreateComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: KaasService, useValue: kaasSvc },
        { provide: InstanceService, useValue: instanceSvc },
        { provide: DiskService, useValue: { listStorageClass: () => of(['default']) } },
        { provide: SubnetService, useValue: { listByAZ: () => of([]) } },
      ],
    }).compileComponents();

    const state = TestBed.inject(StateService);
    state.organization.set({ id: 'org1' } as Organization);
    state.project.set({ id: 'proj1' } as Project);

    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    fixture = TestBed.createComponent(KaasCreateComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  async function selectAz(az: string) {
    component.selectedAz.set(az);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('gates Disaster Recovery on Kubernetes >= 1.35 (tolerating a "v" prefix)', () => {
    component.firstFormGroup.controls.kubeVersion.setValue('v1.34.5');
    expect(component.drSupported()).toBe(false);

    component.firstFormGroup.controls.kubeVersion.setValue('v1.35.5');
    expect(component.drSupported()).toBe(true);
  });

  it('clears the DR toggle when the version drops below 1.35', () => {
    component.firstFormGroup.controls.kubeVersion.setValue('v1.35.5');
    fixture.detectChanges();
    component.disasterRecovery.set(true);

    component.firstFormGroup.controls.kubeVersion.setValue('v1.34.5');
    fixture.detectChanges();
    expect(component.disasterRecovery()).toBe(false);
  });

  describe('GPU', () => {
    beforeEach(async () => {
      component.selectedAz.set('az-gpu');
      component.firstFormGroup.patchValue({ productName: 'cluster-1', az: 'az-gpu', kubeVersion: 'v1.35.0' });
      component.groups.at(0).patchValue({ storageClass: 'default' });
      component.networks = [[{ order: 0, id: 'subnet-1' }]];
      await fixture.whenStable();
    });

    function sentPayload(): CreateKaaS {
      return kaasSvc.create.calls.mostRecent().args[3];
    }

    it('should load the GPU classes of the selected AZ', () => {
      expect(instanceSvc.listGpuClasses).toHaveBeenCalledWith('org1', 'proj1', 'az-gpu');
      expect(component.gpuClassList.value()).toEqual([RTX]);
    });

    it('should omit gpu when the group has none', async () => {
      await component.create();

      expect(sentPayload().spec.groups[0].gpu).toBeUndefined();
    });

    it('should send the selected GPU class', async () => {
      component.groups.at(0).patchValue({ gpu: RTX.id });

      await component.create();

      expect(sentPayload().spec.groups[0].gpu).toEqual([{ device: RTX.id }]);
    });

    it('should reset a class that the new AZ does not offer', async () => {
      component.groups.at(0).patchValue({ gpu: RTX.id });

      component.selectedAz.set('az-no-gpu');
      await fixture.whenStable();

      expect(component.groups.at(0).get('gpu')?.value).toBe(NO_GPU);
    });
  });

  describe('kube versions', () => {
    it('does not load versions before an AZ is selected', () => {
      expect(kaasSvc.getKubeVersions).not.toHaveBeenCalled();
      expect(component.kubeVersions.value()).toEqual([]);
      expect(component.firstFormGroup.controls.kubeVersion.value).toBe('');
    });

    it('loads the versions of the selected AZ and selects the first one', async () => {
      await selectAz('az1');

      expect(kaasSvc.getKubeVersions).toHaveBeenCalledWith('org1', 'proj1', 'az1');
      expect(component.kubeVersions.value()).toEqual(['v1.36.3', 'v1.35.5']);
      expect(component.firstFormGroup.controls.kubeVersion.value).toBe('v1.36.3');
    });

    it('reloads the versions when the AZ changes', async () => {
      await selectAz('az1');
      await selectAz('az2');

      expect(kaasSvc.getKubeVersions).toHaveBeenCalledWith('org1', 'proj1', 'az2');
      expect(component.kubeVersions.value()).toEqual(['v1.34.8']);
      expect(component.firstFormGroup.controls.kubeVersion.value).toBe('v1.34.8');
    });

    it('clears the version when the AZ has no version', async () => {
      await selectAz('az1');
      await selectAz('empty');

      expect(component.kubeVersions.value()).toEqual([]);
      expect(component.firstFormGroup.controls.kubeVersion.value).toBe('');
      expect(component.firstFormGroup.controls.kubeVersion.valid).toBeFalse();
    });

    it('clears the version when the AZ versions cannot be loaded', async () => {
      await selectAz('az1');
      await selectAz('unconfigured');

      expect(component.kubeVersions.value()).toEqual([]);
      expect(component.firstFormGroup.controls.kubeVersion.value).toBe('');
    });
  });
});
