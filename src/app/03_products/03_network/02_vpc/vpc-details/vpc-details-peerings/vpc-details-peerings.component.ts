import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { PeeringStatus, VPCPeering } from '@products/00_shared/models/network/vpc/vpc.model';
import { ProductVPC } from '@products/00_shared/models/product.model';
import { VPCService } from '@products/00_shared/services/vpc.service';
import { SpanCopyComponent } from '@shared/components/span-copy/span-copy.component';
import { StateService } from '@shared/services/state.service';

interface StatusDisplay {
  label: string;
  chip: string;
  help: string;
}

const STATUS: Record<PeeringStatus, StatusDisplay> = {
  Established: { label: 'Established', chip: 'ready', help: 'Both VPCs declare the peering with matching addresses.' },
  Pending: { label: 'Pending', chip: 'pending', help: 'The peer does not declare the peering on its side yet.' },
  Mismatch: {
    label: 'Mismatch',
    chip: 'error',
    help: 'Both VPCs declare the peering, but their addresses do not match.',
  },
  PeerNotFound: {
    label: 'Peer not found',
    chip: 'error',
    help: 'The peer does not exist anymore in this project and AZ.',
  },
  Unknown: {
    label: 'Unknown',
    chip: 'info',
    help: 'The other side cannot be checked: VPCs of other projects are never looked up.',
  },
};

@Component({
  selector: 'spx-vpc-details-peerings',
  imports: [
    MatButtonModule,
    MatChipsModule,
    MatIconModule,
    MatTableModule,
    MatTooltipModule,
    RouterLink,
    SpanCopyComponent,
  ],
  templateUrl: './vpc-details-peerings.component.html',
  styleUrl: './vpc-details-peerings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VpcDetailsPeeringsComponent {
  private stateSvc = inject(StateService);
  private vpcSvc = inject(VPCService);

  az = input.required<string>();
  vpc = input.required<ProductVPC>();

  protected readonly columns = ['id', 'name', 'status', 'local', 'nextHop', 'actions'];

  // Only used to show the names of the internal peers
  private candidates = rxResource({
    params: () => {
      const hasInternalPeer = this.vpc().vpc?.spec.peerings?.some(p => p.type === 'internal');
      const [organization, project] = [this.stateSvc.organization(), this.stateSvc.project()];
      return hasInternalPeer && organization && project
        ? { orgId: organization.id, projectId: project.id, az: this.az(), eid: this.vpc().eid }
        : undefined;
    },
    stream: ({ params }) => this.vpcSvc.listPeeringCandidates(params.orgId, params.projectId, params.az, params.eid),
  });

  protected peerings = computed(() => {
    const names = new Map((this.candidates.hasValue() ? this.candidates.value() : []).map(c => [c.eid, c.productName]));
    return (this.vpc().vpc?.spec.peerings ?? []).map((peering: VPCPeering) => ({
      ...peering,
      name: peering.type === 'external' ? 'VPC of another project' : names.get(peering.vpc) || peering.localId || '',
      hasDetails: peering.type === 'internal' && peering.status !== 'PeerNotFound',
      statusDisplay: STATUS[peering.status] ?? STATUS.Unknown,
    }));
  });
}
