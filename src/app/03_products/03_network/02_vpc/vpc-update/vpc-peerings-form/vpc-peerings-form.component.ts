import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormArray, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { PeeringCandidate } from '@products/00_shared/models/network/vpc/vpc.model';
import { SpanCopyComponent } from '@shared/components/span-copy/span-copy.component';
import { MAX_PEERINGS, newPeeringForm, PeeringForm, syncAddressing } from '../../vpc-peering.utils';

@Component({
  selector: 'spx-vpc-peerings-form',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    SpanCopyComponent,
  ],
  templateUrl: './vpc-peerings-form.component.html',
  styleUrl: './vpc-peerings-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VpcPeeringsFormComponent {
  peerings = input.required<FormArray<PeeringForm>>();
  candidates = input<PeeringCandidate[]>([]);
  /** ID of the VPC being edited */
  vpcEid = input.required<string>();
  /** Emits when a peering is added, removed or edited */
  changed = output<void>();

  protected readonly MAX_PEERINGS = MAX_PEERINGS;
  private candidatesByEid = computed(() => new Map(this.candidates().map(c => [c.eid, c])));

  protected candidate(form: PeeringForm): PeeringCandidate | undefined {
    return form.controls.type.value === 'internal' ? this.candidatesByEid().get(form.controls.vpc.value) : undefined;
  }

  /** A VPC can only be peered once */
  protected isTaken(eid: string, form: PeeringForm): boolean {
    return this.peerings().controls.some(other => other !== form && other.controls.vpc.value === eid);
  }

  protected add() {
    this.peerings().push(newPeeringForm());
    this.changed.emit();
  }

  protected remove(index: number) {
    this.peerings().removeAt(index);
    this.changed.emit();
  }

  protected onTypeChange(form: PeeringForm) {
    form.controls.vpc.reset('');
    form.controls.reciprocal.setValue(false);
    this.changed.emit();
  }

  protected onPeerChange(form: PeeringForm) {
    // Traffic needs both sides: declare the other one too when it is possible
    form.controls.reciprocal.setValue(this.candidate(form)?.reciprocalAllowed ?? false);
    this.changed.emit();
  }

  protected onModeChange(form: PeeringForm) {
    syncAddressing(form);
    this.changed.emit();
  }

  protected onLocalAddressChange(form: PeeringForm) {
    form.controls.remoteConnectIP.updateValueAndValidity();
    this.changed.emit();
  }
}
