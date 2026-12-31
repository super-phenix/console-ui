import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DBaaSService } from '@products/00_shared/services/dbaas.service';
import { DiskService } from '@products/00_shared/services/disk.service';
import { SubnetService } from '@products/00_shared/services/subnet.service';
import { Organization, Project } from '@shared/models/data/organization';
import { StateService } from '@shared/services/state.service';
import { of, throwError } from 'rxjs';

import { DBaaSCreateComponent } from './dbaas-create.component';

describe('DBaaSCreateComponent', () => {
  let component: DBaaSCreateComponent;
  let fixture: ComponentFixture<DBaaSCreateComponent>;
  let dbaasSvc: jasmine.SpyObj<DBaaSService>;

  const versionsByAz: Record<string, string[]> = {
    az1: ['18.4', '17.11'],
    az2: ['17.11'],
    empty: [],
  };

  beforeEach(async () => {
    dbaasSvc = jasmine.createSpyObj<DBaaSService>('DBaaSService', ['create', 'getPostgresVersions']);
    dbaasSvc.getPostgresVersions.and.callFake((_org: string, _project: string, az: string) =>
      az in versionsByAz ? of(versionsByAz[az]) : throwError(() => new Error('409'))
    );

    await TestBed.configureTestingModule({
      imports: [DBaaSCreateComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: DBaaSService, useValue: dbaasSvc },
        { provide: DiskService, useValue: { listStorageClass: () => of(['default']) } },
        { provide: SubnetService, useValue: { listByAZ: () => of([]) } },
      ],
    }).compileComponents();

    const state = TestBed.inject(StateService);
    state.organization.set({ id: 'org1' } as Organization);
    state.project.set({ id: 'proj1' } as Project);

    fixture = TestBed.createComponent(DBaaSCreateComponent);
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

  it('prefills a valid virtual IP', () => {
    expect(component.networkFormGroup.controls.vip.valid).toBe(true);
  });

  const vipCases: { name: string; value: string; valid: boolean }[] = [
    { name: 'in range', value: '198.18.10.20', valid: true },
    { name: 'out of range', value: '10.0.0.1', valid: false },
    { name: 'not an ip', value: 'db.local', valid: false },
    { name: 'empty', value: '', valid: false },
  ];

  vipCases.forEach(({ name, value, valid }) => {
    it(`validates the virtual IP: ${name}`, () => {
      const vip = component.networkFormGroup.controls.vip;
      vip.setValue(value);
      expect(vip.valid).toBe(valid);
    });
  });

  const storageCases: { name: string; value: number; valid: boolean }[] = [
    { name: 'whole number', value: 10, valid: true },
    { name: 'decimal', value: 10.5, valid: false },
    { name: 'below the minimum', value: 0, valid: false },
  ];

  storageCases.forEach(({ name, value, valid }) => {
    it(`validates the storage: ${name}`, () => {
      const storage = component.sizingFormGroup.controls.storage;
      storage.setValue(value);
      expect(storage.valid).toBe(valid);
    });
  });

  it('does not load versions before an AZ is selected', () => {
    expect(dbaasSvc.getPostgresVersions).not.toHaveBeenCalled();
    expect(component.generalFormGroup.controls.version.value).toBe('');
  });

  const versionCases: { name: string; azs: string[]; want: string }[] = [
    { name: 'selects the first version of the AZ', azs: ['az1'], want: '18.4' },
    { name: 'reloads the versions when the AZ changes', azs: ['az1', 'az2'], want: '17.11' },
    { name: 'clears the version when the AZ has none', azs: ['az1', 'empty'], want: '' },
    { name: 'clears the version when the versions fail to load', azs: ['az1', 'unsupported'], want: '' },
  ];

  versionCases.forEach(({ name, azs, want }) => {
    it(name, async () => {
      for (const az of azs) {
        await selectAz(az);
      }
      expect(dbaasSvc.getPostgresVersions).toHaveBeenCalledWith('org1', 'proj1', azs[azs.length - 1]);
      expect(component.generalFormGroup.controls.version.value).toBe(want);
      expect(component.generalFormGroup.controls.version.valid).toBe(!!want);
    });
  });
});
