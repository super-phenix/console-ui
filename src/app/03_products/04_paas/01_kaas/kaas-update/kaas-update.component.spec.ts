import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { NO_GPU } from '@products/00_shared/models/compute/instance/instance';
import { CreateKaasNodes, UpdateKaaS, UpdateKaaSProduct } from '@products/00_shared/models/paas/kaas/kaas';
import { KaasService } from '@products/00_shared/services/kaas.service';
import { Organization, Project } from '@shared/models/data/organization';
import { StateService } from '@shared/services/state.service';
import { NEVER, of, throwError } from 'rxjs';

import { KaasUpdateComponent } from './kaas-update.component';

const RTX_ID = 'nvidia-rtx-pro-6000-bse';

function node(name: string, gpu?: { device: string }[], networkInterfaceMultiqueue?: boolean): CreateKaasNodes {
  return {
    name,
    replicas: 1,
    cpu: 2,
    memory: '4Gi',
    bootDiskSize: 10,
    storageClass: 'default',
    subnets: [{ order: 0, id: 'subnet-1' }],
    gpu,
    networkInterfaceMultiqueue,
  };
}

function product(groups: CreateKaasNodes[]): UpdateKaaSProduct {
  return {
    id: 'kaas-1',
    eid: 'kaas-eid-1',
    productName: 'cluster-1',
    gitops: 'false',
    spec: { kubeVersion: 'v1.35.0', cpNetPol: 'default', workersNetPol: 'default', groups },
  };
}

describe('KaasUpdateComponent', () => {
  let component: KaasUpdateComponent;
  let fixture: ComponentFixture<KaasUpdateComponent>;
  let kaasSvc: jasmine.SpyObj<KaasService>;
  let dialog: jasmine.SpyObj<MatDialog>;

  beforeEach(async () => {
    kaasSvc = jasmine.createSpyObj<KaasService>('KaasService', ['update', 'getForUpdate', 'getKubeVersions']);
    kaasSvc.update.and.returnValue(of({}));
    kaasSvc.getForUpdate.and.returnValue(NEVER);
    kaasSvc.getKubeVersions.and.returnValue(of([]));
    dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    dialog.open.and.returnValue({ afterClosed: () => of(true) } as any);

    await TestBed.configureTestingModule({
      imports: [KaasUpdateComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ az: 'az1', id: 'eid1' }) } } },
        { provide: KaasService, useValue: kaasSvc },
        { provide: MatDialog, useValue: dialog },
      ],
    }).compileComponents();

    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  });

  // Without an organization in the state, the component does not load anything on its own.
  async function create() {
    fixture = TestBed.createComponent(KaasUpdateComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  }

  function selectProject() {
    const state = TestBed.inject(StateService);
    state.organization.set({ id: 'org1' } as Organization);
    state.project.set({ id: 'proj1' } as Project);
  }

  it('should create', async () => {
    await create();
    expect(component).toBeTruthy();
  });

  describe('GPU', () => {
    beforeEach(async () => {
      await create();
      const stateSvc = TestBed.inject(StateService);
      stateSvc.organization.set({ id: 'org-1' } as unknown as Organization);
      stateSvc.project.set({ id: 'proj-1' } as unknown as Project);
      component.selectedAz.set('az-1');
      component.loadKaaSCluser(product([node('pool1', [{ device: RTX_ID }]), node('pool2')]));
      component.networks = [[{ order: 0, id: 'subnet-1' }], [{ order: 0, id: 'subnet-1' }]];
    });

    function sentPayload(): UpdateKaaS {
      return kaasSvc.update.calls.mostRecent().args[4];
    }

    function dialogContent(): string {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (dialog.open.calls.mostRecent().args[1] as any).data.content;
    }

    it('should seed each group with its GPU class', () => {
      expect(component.groups.at(0).get('gpu')?.value).toBe(RTX_ID);
      expect(component.groups.at(1).get('gpu')?.value).toBe(NO_GPU);
      expect(component.gpuChanged()).toBeFalse();
    });

    it('should send the GPU of every group, [] for none', async () => {
      await component.update();

      expect(sentPayload().spec.groups.map(g => g.gpu)).toEqual([[{ device: RTX_ID }], []]);
      expect(dialogContent()).not.toContain('GPU');
    });

    it('should send [] and warn when a GPU is removed', async () => {
      component.groups.at(0).patchValue({ gpu: NO_GPU });

      expect(component.gpuChanged()).toBeTrue();
      await component.update();

      expect(sentPayload().spec.groups[0].gpu).toEqual([]);
      expect(dialogContent()).toContain('replaces its workers');
    });

    it('should not warn for a new group with a GPU', () => {
      component.addNewInstanceGroup();
      component.groups.at(2).patchValue({ gpu: RTX_ID });

      expect(component.gpuChanged()).toBeFalse();
    });
  });

  describe('Network multiqueue', () => {
    beforeEach(async () => {
      await create();
      const stateSvc = TestBed.inject(StateService);
      stateSvc.organization.set({ id: 'org-1' } as unknown as Organization);
      stateSvc.project.set({ id: 'proj-1' } as unknown as Project);
      component.selectedAz.set('az-1');
      component.loadKaaSCluser(product([node('pool1', undefined, true), node('pool2')]));
      component.networks = [[{ order: 0, id: 'subnet-1' }], [{ order: 0, id: 'subnet-1' }]];
    });

    function sentPayload(): UpdateKaaS {
      return kaasSvc.update.calls.mostRecent().args[4];
    }

    function dialogContent(): string {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (dialog.open.calls.mostRecent().args[1] as any).data.content;
    }

    it('should seed each group with its value, off when omitted', () => {
      expect(component.groups.at(0).get('networkInterfaceMultiqueue')?.value).toBeTrue();
      expect(component.groups.at(1).get('networkInterfaceMultiqueue')?.value).toBeFalse();
      expect(component.multiqueueChanged()).toBeFalse();
    });

    it('should send the value of every group without a warning when unchanged', async () => {
      await component.update();

      expect(sentPayload().spec.groups.map(g => g.networkInterfaceMultiqueue)).toEqual([true, false]);
      expect(dialogContent()).not.toContain('replaces its workers');
    });

    it('should warn when it is turned on for an existing group', async () => {
      component.groups.at(1).patchValue({ networkInterfaceMultiqueue: true });

      expect(component.multiqueueChanged()).toBeTrue();
      await component.update();

      expect(sentPayload().spec.groups[1].networkInterfaceMultiqueue).toBeTrue();
      expect(dialogContent()).toContain('Changing the network multiqueue of a node group replaces its workers');
    });

    it('should name both changes when the GPU changes too', async () => {
      component.groups.at(0).patchValue({ networkInterfaceMultiqueue: false, gpu: RTX_ID });
      await component.update();

      expect(dialogContent()).toContain('Changing the GPU or the network multiqueue of a node group');
    });

    it('should not warn for a new group with multiqueue', () => {
      component.addNewInstanceGroup();
      component.groups.at(2).patchValue({ networkInterfaceMultiqueue: true });

      expect(component.multiqueueChanged()).toBeFalse();
    });
  });

  it('loads the kube versions of the cluster AZ', async () => {
    kaasSvc.getKubeVersions.and.returnValue(of(['v1.36.3', 'v1.35.5']));
    selectProject();
    await create();

    expect(kaasSvc.getKubeVersions).toHaveBeenCalledWith('org1', 'proj1', 'az1');
    expect(component.kubeVersions()).toEqual(['v1.36.3', 'v1.35.5']);
  });

  it('keeps an empty version list when the AZ versions cannot be loaded', async () => {
    kaasSvc.getKubeVersions.and.returnValue(throwError(() => new Error('503')));
    selectProject();
    await create();

    expect(component.kubeVersions()).toEqual([]);
  });
});
