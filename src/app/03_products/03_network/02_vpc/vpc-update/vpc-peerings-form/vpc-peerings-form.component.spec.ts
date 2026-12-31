import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormArray } from '@angular/forms';
import { PeeringCandidate } from '@products/00_shared/models/network/vpc/vpc.model';
import { newPeeringForm, PeeringForm } from '../../vpc-peering.utils';
import { VpcPeeringsFormComponent } from './vpc-peerings-form.component';

const candidate = (eid: string, overrides: Partial<PeeringCandidate> = {}): PeeringCandidate => ({
  eid,
  id: eid,
  productName: `name-${eid}`,
  gitops: 'false',
  peered: false,
  declaresPeering: false,
  reciprocalAllowed: true,
  ...overrides,
});

describe('VpcPeeringsFormComponent', () => {
  let fixture: ComponentFixture<VpcPeeringsFormComponent>;
  let component: VpcPeeringsFormComponent;
  let peerings: FormArray<PeeringForm>;

  const text = () => (fixture.nativeElement as HTMLElement).textContent;
  const select = (eid: string) => {
    peerings.at(0).controls.vpc.setValue(eid);
    component['onPeerChange'](peerings.at(0));
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [VpcPeeringsFormComponent] }).compileComponents();
    peerings = new FormArray([newPeeringForm()]);
    fixture = TestBed.createComponent(VpcPeeringsFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('peerings', peerings);
    fixture.componentRef.setInput('vpcEid', 'self');
    fixture.componentRef.setInput('candidates', [
      candidate('free'),
      candidate('declared', { declaresPeering: true, reciprocalAllowed: false }),
      candidate('gitops', { gitops: 'true', reciprocalAllowed: false }),
    ]);
    fixture.detectChanges();
  });

  it('should propose to declare both sides when it is allowed', () => {
    select('free');
    expect(peerings.at(0).controls.reciprocal.value).toBeTrue();
    expect(text()).toContain('Also declare the peering on name-free');
  });

  it('should not declare the other side when it is not allowed', () => {
    select('declared');
    expect(peerings.at(0).controls.reciprocal.value).toBeFalse();
    expect(text()).toContain('already declares the peering');

    select('gitops');
    expect(peerings.at(0).controls.reciprocal.value).toBeFalse();
    expect(text()).toContain('managed by GitOps');
    expect(fixture.nativeElement.querySelector('mat-checkbox')).toBeNull();
  });

  it('should show the ID to give to the other project for an external peer', () => {
    select('free');
    peerings.at(0).controls.type.setValue('external');
    component['onTypeChange'](peerings.at(0));
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();

    expect(peerings.at(0).getRawValue()).toEqual(
      jasmine.objectContaining({ type: 'external', vpc: '', reciprocal: false })
    );
    expect(text()).toContain('The other project must declare the peering back');
    expect(text()).toContain('self');
  });

  it('should add and remove peerings up to the maximum', () => {
    const changed = jasmine.createSpy('changed');
    component.changed.subscribe(changed);
    const button = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Add peering')
    )!;

    for (let i = 0; i < 20; i++) {
      button.click();
      fixture.detectChanges();
    }
    expect(peerings.length).toBe(16);
    expect(button.disabled).toBeTrue();

    fixture.nativeElement.querySelector('button[aria-label="Remove peering"]').click();
    expect(peerings.length).toBe(15);
    expect(changed).toHaveBeenCalledTimes(16);
  });
});
