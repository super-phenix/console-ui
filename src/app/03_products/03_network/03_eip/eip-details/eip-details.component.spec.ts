import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ProductEIP } from '@products/00_shared/models/product.model';
import { EipService } from '@products/00_shared/services/eip.service';
import { SubnetService } from '@products/00_shared/services/subnet.service';
import { GENERATED_LABEL_KEY } from '@shared/models/consts';
import { PermissionsEnum } from '@shared/models/permissions/permission.enum';
import { PermissionService } from '@shared/services/permission.service';
import { StateService } from '@shared/services/state.service';
import { of } from 'rxjs';

import { EipDetailsComponent } from './eip-details.component';

describe('EipDetailsComponent', () => {
  let fixture: ComponentFixture<EipDetailsComponent>;
  let eipSvc: jasmine.SpyObj<EipService>;

  const eip = (product: Partial<ProductEIP>, labels: Record<string, string> = {}): ProductEIP =>
    ({
      id: 'eip-1',
      eid: 'eip-1',
      productName: 'eip-1',
      codeAZ: 'az1',
      gitops: 'false',
      eip: { metadata: { name: 'eip-1', labels }, spec: {}, status: { ready: true, ip: '203.0.113.10' } },
      ...product,
    }) as unknown as ProductEIP;

  beforeEach(async () => {
    eipSvc = jasmine.createSpyObj<EipService>('EipService', ['get']);

    await TestBed.configureTestingModule({
      imports: [EipDetailsComponent],
      providers: [
        provideRouter([]),
        { provide: EipService, useValue: eipSvc },
        { provide: SubnetService, useValue: { get: () => of() } },
        { provide: ActivatedRoute, useValue: { params: of({ az: 'az1', id: 'eip-1' }) } },
        {
          provide: PermissionService,
          useValue: { permissions: signal([PermissionsEnum.ProjectEipWrite, PermissionsEnum.ProjectArgoCdRead]) },
        },
        {
          provide: StateService,
          useValue: { organization: signal({ id: 'org' }), project: signal({ id: 'project' }), azList: signal([]) },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach(el => el.replaceChildren());
  });

  async function render(product: ProductEIP) {
    eipSvc.get.and.returnValue(of(product));
    fixture = TestBed.createComponent(EipDetailsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const cases: {
    name: string;
    product: ProductEIP;
    actions: string[];
    unsynced: boolean;
    managed: boolean;
  }[] = [
    {
      name: 'user Elastic IP',
      product: eip({ productTypeId: 'eip' }),
      actions: ['Edit Elastic IP button', 'Delete Elastic IP button'],
      unsynced: false,
      managed: false,
    },
    {
      name: 'user Elastic IP missing from the database',
      product: eip({}),
      actions: ['Edit Elastic IP button', 'Delete Elastic IP button'],
      unsynced: true,
      managed: false,
    },
    {
      name: 'generated Elastic IP',
      product: eip({}, { [GENERATED_LABEL_KEY]: 'true' }),
      actions: [],
      unsynced: false,
      managed: true,
    },
    {
      name: 'generated Elastic IP managed by GitOps',
      product: eip({ gitops: 'true' }, { [GENERATED_LABEL_KEY]: 'true' }),
      actions: ['See in ArgoCD'],
      unsynced: false,
      managed: true,
    },
  ];

  cases.forEach(({ name, product, actions, unsynced, managed }) => {
    it(`shows the actions and banners of a ${name}`, async () => {
      await render(product);

      const options = fixture.nativeElement.querySelector('[aria-label="Open options"]') as HTMLButtonElement | null;
      expect(!!options).toBe(actions.length > 0);
      options?.click();
      fixture.detectChanges();
      await fixture.whenStable();

      const items = Array.from(document.querySelectorAll('[mat-menu-item]')).map(i => i.getAttribute('aria-label'));
      expect(items).toEqual(actions);

      const text = fixture.nativeElement.textContent;
      expect(text.includes('Product not synchronized')).toBe(unsynced);
      expect(text.includes('Managed by another product')).toBe(managed);
    });
  });
});
