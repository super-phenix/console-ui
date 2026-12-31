import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { UpdateDBaaSProduct } from '@products/00_shared/models/paas/dbaas/dbaas.model';
import { DBaaSService } from '@products/00_shared/services/dbaas.service';
import { SubnetService } from '@products/00_shared/services/subnet.service';
import { PermissionsEnum } from '@shared/models/permissions/permission.enum';
import { PermissionService } from '@shared/services/permission.service';
import { StateService } from '@shared/services/state.service';
import { of } from 'rxjs';

import { DBaaSUpdateComponent } from './dbaas-update.component';

describe('DBaaSUpdateComponent', () => {
  let component: DBaaSUpdateComponent;
  let fixture: ComponentFixture<DBaaSUpdateComponent>;

  const app: UpdateDBaaSProduct = {
    id: 'db-1',
    eid: 'db-1',
    productName: 'db-1',
    codeAZ: 'az1',
    gitops: 'false',
    spec: {
      version: '17.11',
      instances: 1,
      cpu: 1,
      memory: '2Gi',
      storage: 20,
      storageClass: 'default',
      subnetEId: 'subnet-1',
      vip: '198.18.1.10',
      externalAccess: false,
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DBaaSUpdateComponent],
      providers: [
        provideRouter([]),
        {
          provide: DBaaSService,
          useValue: { getForUpdate: () => of(app), getPostgresVersions: () => of(['18.4', '17.11']) },
        },
        { provide: SubnetService, useValue: { get: () => of({ eid: 'subnet-1', productName: 'subnet-1' }) } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ az: 'az1', id: 'db-1' }) } },
        },
        { provide: PermissionService, useValue: { permissions: signal([PermissionsEnum.ProjectDBaaSWrite]) } },
        {
          provide: StateService,
          useValue: { organization: signal({ id: 'org' }), project: signal({ id: 'project' }), azList: signal([]) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DBaaSUpdateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  const storageCases: { name: string; value: number; valid: boolean }[] = [
    { name: 'current size', value: 20, valid: true },
    { name: 'decimal', value: 20.5, valid: false },
    { name: 'below the current size', value: 19, valid: false },
  ];

  storageCases.forEach(({ name, value, valid }) => {
    it(`validates the storage: ${name}`, () => {
      const storage = component.formGroup.controls.storage;
      expect(storage.value).toBe(20);
      storage.setValue(value);
      expect(storage.valid).toBe(valid);
    });
  });
});
