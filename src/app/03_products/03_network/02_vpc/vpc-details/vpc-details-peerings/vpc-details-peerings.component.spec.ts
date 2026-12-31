import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { VPCPeering } from '@products/00_shared/models/network/vpc/vpc.model';
import { ProductVPC } from '@products/00_shared/models/product.model';
import { VPCService } from '@products/00_shared/services/vpc.service';
import { Organization, Project } from '@shared/models/data/organization';
import { StateService } from '@shared/services/state.service';
import { of, throwError } from 'rxjs';
import { VpcDetailsPeeringsComponent } from './vpc-details-peerings.component';

const link = { localIPv4: '169.254.5.1/30', localIPv6: '', nextHopIPv4: '169.254.5.2' };
const internal: VPCPeering = { type: 'internal', vpc: 'spx-peer', localId: 'peer-id', link, status: 'Established' };
const external: VPCPeering = {
  type: 'external',
  vpc: 'spx-other',
  link: { ...link, nextHopIPv4: '' },
  status: 'Unknown',
};

describe('VpcDetailsPeeringsComponent', () => {
  let fixture: ComponentFixture<VpcDetailsPeeringsComponent>;
  let listPeeringCandidates: jasmine.Spy;

  const element = () => fixture.nativeElement as HTMLElement;
  const render = async (peerings?: VPCPeering[]) => {
    fixture.componentRef.setInput('vpc', { eid: 'spx-self', vpc: { spec: { peerings } } } as ProductVPC);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    listPeeringCandidates = jasmine
      .createSpy('listPeeringCandidates')
      .and.returnValue(of([{ eid: 'spx-peer', productName: 'peer-name' }]));
    await TestBed.configureTestingModule({
      imports: [VpcDetailsPeeringsComponent],
      providers: [provideRouter([]), { provide: VPCService, useValue: { listPeeringCandidates } }],
    }).compileComponents();
    const state = TestBed.inject(StateService);
    state.organization.set({ id: 'org' } as Organization);
    state.project.set({ id: 'project' } as Project);

    fixture = TestBed.createComponent(VpcDetailsPeeringsComponent);
    fixture.componentRef.setInput('az', 'par1');
  });

  it('should show the name, status and next hop of an internal peer, with a link to it', async () => {
    await render([internal]);
    expect(listPeeringCandidates).toHaveBeenCalledOnceWith('org', 'project', 'par1', 'spx-self');
    expect(element().querySelector('mat-cell.mat-column-id')?.textContent).toContain('spx-peer');
    expect(element().querySelector('mat-cell.mat-column-name')?.textContent?.trim()).toBe('peer-name');
    expect(element().textContent).toContain('169.254.5.2');
    expect(element().querySelector('.status-chip--ready')?.textContent).toContain('Established');
    expect(element().querySelector('a')?.getAttribute('href')).toBe('/products/network/vpc/details/par1/spx-peer');
  });

  it('should fall back to the local ID when the names cannot be listed', async () => {
    listPeeringCandidates.and.returnValue(throwError(() => new Error('forbidden')));
    await render([internal]);
    expect(element().textContent).toContain('peer-id');
  });

  it('should not look up or link an external peer', async () => {
    await render([external]);
    expect(listPeeringCandidates).not.toHaveBeenCalled();
    expect(element().textContent).toContain('VPC of another project');
    expect(element().querySelector('a')).toBeNull();
  });

  it('should not link a peer that does not exist anymore', async () => {
    await render([{ ...internal, status: 'PeerNotFound' }]);
    expect(element().querySelector('.status-chip--error')?.textContent).toContain('Peer not found');
    expect(element().querySelector('a')).toBeNull();
  });

  it('should tell when there is no peering', async () => {
    await render();
    expect(element().textContent).toContain('No peerings for this VPC.');
  });
});
