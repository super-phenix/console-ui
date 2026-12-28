import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { VPCPeering } from '@products/00_shared/models/network/vpc/vpc.model';
import { ProductVPC } from '@products/00_shared/models/product.model';
import { SubnetService } from '@products/00_shared/services/subnet.service';
import { VPCService } from '@products/00_shared/services/vpc.service';
import { Organization, Project } from '@shared/models/data/organization';
import { PermissionsEnum } from '@shared/models/permissions/permission.enum';
import { PermissionService } from '@shared/services/permission.service';
import { StateService } from '@shared/services/state.service';
import { of } from 'rxjs';
import { newPeeringForm } from '../vpc-peering.utils';
import { VpcUpdateComponent } from './vpc-update.component';

const peering: VPCPeering = {
  type: 'internal',
  vpc: 'spx-peer',
  link: {
    localIPv4: '169.254.5.1/30',
    localIPv6: 'fd00:169:254::501/126',
    nextHopIPv4: '169.254.5.2',
    nextHopIPv6: 'fd00:169:254::502',
  },
  status: 'Established',
};

describe('VpcUpdateComponent', () => {
  let component: VpcUpdateComponent;
  let fixture: ComponentFixture<VpcUpdateComponent>;
  let vpcSvc: jasmine.SpyObj<VPCService>;

  const create = async (permissions: PermissionsEnum[]) => {
    TestBed.inject(PermissionService).permissions.set(permissions);
    fixture = TestBed.createComponent(VpcUpdateComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  };
  const all = [PermissionsEnum.ProjectVPCRead, PermissionsEnum.ProjectVPCWrite, PermissionsEnum.ProjectSubnetRead];
  const steps = () =>
    Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.mat-step-text-label')).map(e =>
      e.textContent?.trim()
    );
  const sentBody = async () => {
    await component.update();
    return vpcSvc.update.calls.mostRecent().args[4];
  };

  beforeEach(async () => {
    vpcSvc = jasmine.createSpyObj<VPCService>('VPCService', ['get', 'update', 'listPeeringCandidates']);
    vpcSvc.get.and.callFake(() =>
      of({
        eid: 'spx-self',
        productName: 'my-vpc',
        vpc: {
          spec: {
            staticRoutes: [
              { policy: 'policyDst', cidr: '10.2.0.0/24', nextHopIP: '169.254.5.2', routeTable: 'spx-subnet' },
            ],
            peerings: [peering],
          },
          status: { subnets: ['spx-subnet'] },
        },
      } as unknown as ProductVPC)
    );
    vpcSvc.update.and.returnValue(of({ eid: 'spx-self' }) as unknown as ReturnType<VPCService['update']>);
    vpcSvc.listPeeringCandidates.and.returnValue(
      of([
        {
          eid: 'spx-peer',
          id: 'peer',
          productName: 'peer-name',
          gitops: 'false',
          peered: true,
          declaresPeering: true,
          reciprocalAllowed: false,
        },
      ])
    );

    await TestBed.configureTestingModule({
      imports: [VpcUpdateComponent],
      providers: [
        provideRouter([]),
        { provide: VPCService, useValue: vpcSvc },
        {
          provide: SubnetService,
          useValue: { get: () => of({ eid: 'spx-subnet', subnet: { spec: { cidrBlock: '10.1.0.0/24' } } }) },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ az: 'par1', id: 'spx-self' }) } },
        },
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(true) }) } },
      ],
    }).compileComponents();
    const state = TestBed.inject(StateService);
    state.organization.set({ id: 'org' } as Organization);
    state.project.set({ id: 'project' } as Project);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  });

  it('should load the peerings of the VPC', async () => {
    await create(all);
    expect(steps()).toEqual(['General Information', 'Peerings', 'Static Routes']);
    expect(component.peeringsForm.length).toBe(1);
    expect(component.canUpdate()).toBeTrue();
  });

  it('should not send the peerings when they are unchanged', async () => {
    await create(all);
    const body = await sentBody();
    expect(body.peerings).toBeUndefined();
    expect(body.staticRoutes?.length).toBe(1);
  });

  it('should send all the peerings when one is changed', async () => {
    await create(all);
    const added = newPeeringForm();
    added.patchValue({ vpc: 'spx-new', reciprocal: true });
    component.peeringsForm.push(added);
    expect((await sentBody()).peerings).toEqual([
      { type: 'internal', vpc: 'spx-peer' },
      { type: 'internal', vpc: 'spx-new', reciprocal: true },
    ]);
  });

  it('should send an empty list when the last peering is removed', async () => {
    await create(all);
    component.secondFormGroup.clear();
    component.peeringsForm.clear();
    expect((await sentBody()).peerings).toEqual([]);
  });

  it('should hide the peerings without the permission to read VPCs', async () => {
    await create([PermissionsEnum.ProjectVPCWrite, PermissionsEnum.ProjectSubnetRead]);
    expect(steps()).toEqual(['General Information', 'Static Routes']);
    expect(vpcSvc.listPeeringCandidates).not.toHaveBeenCalled();
    component.peeringsForm.clear();
    component.secondFormGroup.clear();
    expect((await sentBody()).peerings).toBeUndefined();
  });

  it('should accept the next hops of the peers in the static routes', async () => {
    await create(all);
    const nextHop = component.secondFormGroup.at(0).get('nextHopIP')!;
    for (const [ip, valid] of [
      ['169.254.5.2', true],
      ['fd00:169:254:0:0:0:0:502', true],
      ['10.1.0.7', true],
      ['169.254.5.1', false],
      ['10.9.0.1', false],
    ] as const) {
      nextHop.setValue(ip);
      expect(nextHop.valid).withContext(ip).toBe(valid);
    }
  });

  it('should invalidate the routes going through a removed peering', async () => {
    await create(all);
    component.peeringsForm.clear();
    component.onPeeringsChange();
    expect(component.secondFormGroup.at(0).get('nextHopIP')?.hasError('ipRange')).toBeTrue();
    expect(component.canUpdate()).toBeFalse();
  });

  it('should invalidate them without the permission to read subnets too', async () => {
    await create([PermissionsEnum.ProjectVPCRead, PermissionsEnum.ProjectVPCWrite]);
    expect(component.canUpdate()).toBeTrue();
    component.peeringsForm.removeAt(0);
    component.onPeeringsChange();
    expect(component.secondFormGroup.at(0).get('nextHopIP')?.hasError('ipRange')).toBeTrue();

    // The other addresses cannot be checked without the subnets
    component.secondFormGroup.at(0).get('nextHopIP')?.setValue('10.9.0.1');
    expect(component.canUpdate()).toBeTrue();
  });

  it('should suggest the next hops in the family of the route', async () => {
    await create(all);
    expect(component.nextHopOptions('10.0.0.0/8')).toEqual([{ ip: '169.254.5.2', peer: 'peer-name' }]);
    expect(component.nextHopOptions('fd00::/8')).toEqual([{ ip: 'fd00:169:254::502', peer: 'peer-name' }]);
    expect(component.nextHopOptions('').length).toBe(2);
  });

  it('should free a slot when a static route is removed', async () => {
    await create(all);
    component.addStaticRoute();
    expect(component.manualRoutesCount()).toBe(2);
    component.removeStaticRoute(1);
    expect(component.manualRoutesCount()).toBe(1);
  });
});
