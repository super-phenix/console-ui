import { FormArray } from '@angular/forms';
import { VPCPeering } from '@products/00_shared/models/network/vpc/vpc.model';
import {
  isLinkAddress,
  isPeerNextHop,
  newPeeringForm,
  PeeringForm,
  peeringNextHops,
  syncAddressing,
  toPeeringInput,
  uniquePeersValidator,
} from './vpc-peering.utils';

const SELF = 'spx-22222222-2222-2222-2222-222222222222';
const LOWER = 'spx-11111111-1111-1111-1111-111111111111';
const HIGHER = 'spx-33333333-3333-3333-3333-333333333333';

const saved: VPCPeering = {
  type: 'internal',
  vpc: HIGHER,
  link: { localIPv4: '169.254.5.1/30', localIPv6: '', nextHopIPv4: '169.254.5.2' },
  status: 'Pending',
};

function addressesForm(localConnectIP: string, remoteConnectIP: string): PeeringForm {
  const form = newPeeringForm();
  form.patchValue({ vpc: HIGHER, mode: 'addresses', localConnectIP, remoteConnectIP });
  syncAddressing(form);
  return form;
}

describe('VPC peering utils', () => {
  describe('form', () => {
    it('should require a peer', () => {
      const form = newPeeringForm();
      expect(form.valid).toBeFalse();
      form.controls.vpc.setValue(HIGHER);
      expect(form.valid).toBeTrue();
    });

    it('should only accept the ID of a VPC for an external peer', () => {
      const form = newPeeringForm();
      form.patchValue({ type: 'external' });
      form.controls.vpc.setValue('my-vpc');
      expect(form.controls.vpc.hasError('vpcId')).toBeTrue();
      form.controls.vpc.setValue(HIGHER);
      expect(form.valid).toBeTrue();
    });

    it('should only validate the range when it is used', () => {
      const form = newPeeringForm(saved);
      expect(form.valid).toBeTrue();
      form.controls.mode.setValue('range');
      syncAddressing(form);
      expect(form.valid).toBeFalse();

      for (const range of ['169.254.10.1/30', '169.254.10.0/29', '10.0.0.0/30', '169.254.10.0']) {
        form.controls.range.setValue(range);
        expect(form.controls.range.hasError('peeringRange')).withContext(range).toBeTrue();
      }
      form.controls.range.setValue('169.254.10.4/30');
      expect(form.valid).toBeTrue();
    });

    it('should accept two hosts of the same network as addresses', () => {
      expect(addressesForm('169.254.10.1/30', '169.254.10.2').valid).toBeTrue();
      expect(addressesForm('169.254.10.1/16', '169.254.200.9').valid).toBeTrue();
    });

    it('should reject invalid addresses', () => {
      for (const local of ['169.254.10.1', '169.254.10.1/31', '169.254.10.1/15', '10.0.0.1/30', '169.254.10.0/30']) {
        const control = addressesForm(local, '169.254.10.2').controls.localConnectIP;
        expect(control.hasError('peeringLocal')).withContext(local).toBeTrue();
      }
      for (const remote of ['169.254.10.2/30', '10.0.0.2']) {
        const control = addressesForm('169.254.10.1/30', remote).controls.remoteConnectIP;
        expect(control.hasError('peeringRemote')).withContext(remote).toBeTrue();
      }
      for (const remote of ['169.254.10.1', '169.254.10.3', '169.254.10.5']) {
        const control = addressesForm('169.254.10.1/30', remote).controls.remoteConnectIP;
        expect(control.hasError('peeringNetwork')).withContext(remote).toBeTrue();
      }
    });

    it('should reject the same peer twice', () => {
      const other = newPeeringForm();
      const array = new FormArray([newPeeringForm(saved), other], uniquePeersValidator);
      expect(array.hasError('uniquePeers')).toBeFalse();
      other.controls.vpc.setValue(HIGHER);
      expect(array.hasError('uniquePeers')).toBeTrue();
    });
  });

  describe('toPeeringInput', () => {
    it('should only keep the fields of the selected addressing mode', () => {
      const form = addressesForm('169.254.10.1/30', '169.254.10.2');
      expect(toPeeringInput(form)).toEqual({
        type: 'internal',
        vpc: HIGHER,
        localConnectIP: '169.254.10.1/30',
        remoteConnectIP: '169.254.10.2',
      });
      form.patchValue({ mode: 'range', range: ' 169.254.10.0/30 ' });
      expect(toPeeringInput(form)).toEqual({ type: 'internal', vpc: HIGHER, range: '169.254.10.0/30' });
      form.patchValue({ mode: 'auto' });
      expect(toPeeringInput(form)).toEqual({ type: 'internal', vpc: HIGHER });
    });

    it('should never send reciprocal for an external peer', () => {
      const form = newPeeringForm(saved);
      form.patchValue({ reciprocal: true });
      expect(toPeeringInput(form).reciprocal).toBeTrue();
      form.patchValue({ type: 'external' });
      expect(toPeeringInput(form).reciprocal).toBeUndefined();
    });
  });

  describe('peeringNextHops', () => {
    it('should use the addresses of the saved peering while it is unchanged', () => {
      expect(peeringNextHops(SELF, { type: 'internal', vpc: HIGHER }, saved)).toEqual({
        ipv4: '169.254.5.2',
        ipv6: undefined,
      });
    });

    it('should not know the addresses of a new automatic peering', () => {
      expect(peeringNextHops(SELF, { type: 'internal', vpc: HIGHER })).toBeUndefined();
    });

    it('should rank the VPCs by ID in a range', () => {
      const range = '169.254.10.0/30';
      expect(peeringNextHops(SELF, { type: 'internal', vpc: HIGHER, range }, saved)).toEqual({
        ipv4: '169.254.10.2',
        ipv6: 'fd00:169:254::a02',
      });
      expect(peeringNextHops(SELF, { type: 'internal', vpc: LOWER, range })?.ipv4).toBe('169.254.10.1');
    });

    it('should use the address given for the peer', () => {
      const input = { type: 'external', vpc: HIGHER, localConnectIP: '169.254.1.1/24' } as const;
      expect(peeringNextHops(SELF, { ...input, remoteConnectIP: '169.254.1.9' })?.ipv4).toBe('169.254.1.9');
      expect(peeringNextHops(SELF, { ...input, remoteConnectIP: 'nope' })).toBeUndefined();
    });
  });

  it('should recognize the next hops, however they are written', () => {
    const nextHops = { ipv4: '169.254.10.2', ipv6: 'fd00:169:254::a02' };
    expect(isPeerNextHop('169.254.10.2', nextHops)).toBeTrue();
    expect(isPeerNextHop('fd00:169:254:0::a02', nextHops)).toBeTrue();
    expect(isPeerNextHop('169.254.10.1', nextHops)).toBeFalse();
    expect(isPeerNextHop('169.254.10.2')).toBeFalse();
  });

  it('should recognize the addresses of the links', () => {
    expect(['169.254.10.2', 'fd00:169:254::a02'].every(isLinkAddress)).toBeTrue();
    expect(['10.1.0.2', 'fd00:169:255::a02', ''].some(isLinkAddress)).toBeFalse();
  });
});
