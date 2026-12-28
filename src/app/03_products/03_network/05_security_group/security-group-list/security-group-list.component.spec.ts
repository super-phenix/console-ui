import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SecurityGroupService } from '@products/00_shared/services/security-group.service';
import { APP_NAME_CLUSTER_LABEL_VALUE, APP_NAME_LABEL_KEY, GENERATED_LABEL_KEY } from '@shared/models/consts';
import { LocalStorageService, SECURITY_GROUP_SHOW_CLUSTER_KEY } from '@shared/services/local-storage.service';
import { PermissionService } from '@shared/services/permission.service';
import { StateService } from '@shared/services/state.service';
import { of } from 'rxjs';

import { SecurityGroupListComponent } from './security-group-list.component';

describe('SecurityGroupListComponent', () => {
  let component: SecurityGroupListComponent;
  let fixture: ComponentFixture<SecurityGroupListComponent>;

  let showManaged: ReturnType<typeof signal<string | null>>;

  const securityGroup = (eid: string, labels: Record<string, string>) => ({
    id: eid,
    eid,
    productName: eid,
    codeAZ: 'az-1',
    gitops: 'false',
    securityGroup: { metadata: { name: eid, labels } },
  });

  beforeEach(async () => {
    showManaged = signal<string | null>(null);
    const list = [
      securityGroup('user', {}),
      securityGroup('kaas', { [APP_NAME_LABEL_KEY]: APP_NAME_CLUSTER_LABEL_VALUE }),
      securityGroup('database', { [GENERATED_LABEL_KEY]: 'true' }),
    ];

    await TestBed.configureTestingModule({
      imports: [SecurityGroupListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: SecurityGroupService, useValue: { list: () => of(list) } },
        { provide: PermissionService, useValue: { permissions: signal([]) } },
        {
          provide: StateService,
          useValue: { organization: signal({ id: 'org' }), project: signal({ id: 'project' }), azList: signal([]) },
        },
        {
          provide: LocalStorageService,
          useValue: {
            getValue: (key: string) => (key === SECURITY_GROUP_SHOW_CLUSTER_KEY ? showManaged : signal(null)),
            setValue: () => undefined,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SecurityGroupListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show managed security groups by default', () => {
    expect(component.dataSource().filteredData.map(i => i.data.eid).sort()).toEqual(['database', 'kaas', 'user']);
  });

  it('should hide KaaS and database security groups when the toggle is off', () => {
    showManaged.set('false');
    expect(component.dataSource().filteredData.map(i => i.data.eid)).toEqual(['user']);
  });
});
