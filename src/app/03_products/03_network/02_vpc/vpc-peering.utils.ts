import { AbstractControl, FormArray, FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import {
  PeeringAddressing,
  PeeringInput,
  PeeringType,
  VPCPeering,
} from '@products/00_shared/models/network/vpc/vpc.model';
import { IsIPinRange, IsValidIPv4 } from '@products/00_shared/utils/ip';

export const MAX_PEERINGS = 16;

/** How the addresses of a peering are chosen: automatically, from a /30, or one by one */
export type AddressingMode = 'auto' | 'range' | 'addresses';

export type PeeringForm = FormGroup<{
  type: FormControl<PeeringType>;
  vpc: FormControl<string>;
  mode: FormControl<AddressingMode>;
  range: FormControl<string>;
  localConnectIP: FormControl<string>;
  remoteConnectIP: FormControl<string>;
  reciprocal: FormControl<boolean>;
}>;

export interface PeeringNextHops {
  ipv4?: string;
  ipv6?: string;
}

const vpcIdRegex = /^[a-z0-9-]+-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// --- Addresses -------------------------------------------------------------------------------------------
// Same rules as superphenix-controller (peering_link.go): the addresses are in 169.254.0.0/16, and their IPv6
// image is fd00:169:254::XXYY for 169.254.X.Y.

/** Offset of an address in 169.254.0.0/16, undefined when it is outside */
function linkOffset(ip: string): number | undefined {
  if (!IsValidIPv4(ip)) {
    return undefined;
  }
  const [a, b, c, d] = ip.split('.').map(Number);
  return a === 169 && b === 254 ? c * 256 + d : undefined;
}

function toNextHops(offset: number): PeeringNextHops {
  return {
    ipv4: `169.254.${Math.floor(offset / 256)}.${offset % 256}`,
    ipv6: `fd00:169:254::${offset.toString(16)}`,
  };
}

/** Network address of a range override (169.254.x.y/30) */
function parseRange(range: string): number | undefined {
  const [ip, prefix, ...rest] = range.trim().split('/');
  const offset = linkOffset(ip);
  return rest.length === 0 && prefix === '30' && offset !== undefined && offset % 4 === 0 ? offset : undefined;
}

/** Address and network of a localConnectIP override (169.254.x.y/z, z between 16 and 30) */
function parseLocalAddress(address: string): { offset: number; start: number; size: number } | undefined {
  const [ip, prefix, ...rest] = address.trim().split('/');
  const offset = linkOffset(ip);
  if (rest.length > 0 || offset === undefined || !/^(1[6-9]|2\d|30)$/.test(prefix ?? '')) {
    return undefined;
  }
  const size = 2 ** (32 - Number(prefix));
  const start = Math.floor(offset / size) * size;
  return offset === start || offset === start + size - 1 ? undefined : { offset, start, size };
}

function rangeValidator(control: AbstractControl<string>): ValidationErrors | null {
  return control.value && parseRange(control.value) === undefined ? { peeringRange: true } : null;
}

function localAddressValidator(control: AbstractControl<string>): ValidationErrors | null {
  return control.value && !parseLocalAddress(control.value) ? { peeringLocal: true } : null;
}

/** The address of the peer must be another host of the network of localConnectIP */
function remoteAddressValidator(control: AbstractControl<string>): ValidationErrors | null {
  if (!control.value) {
    return null;
  }
  const remote = linkOffset(control.value.trim());
  if (remote === undefined) {
    return { peeringRemote: true };
  }
  const local = parseLocalAddress(control.parent?.get('localConnectIP')?.value ?? '');
  if (!local) {
    return null;
  }
  const isHost = remote > local.start && remote < local.start + local.size - 1;
  return isHost && remote !== local.offset ? null : { peeringNetwork: true };
}

function peerValidator(control: AbstractControl<string>): ValidationErrors | null {
  const external = control.parent?.get('type')?.value === 'external';
  return external && control.value && !vpcIdRegex.test(control.value.trim()) ? { vpcId: true } : null;
}

// --- Form ------------------------------------------------------------------------------------------------

export function addressingMode(peering?: PeeringAddressing): AddressingMode {
  if (peering?.localConnectIP) {
    return 'addresses';
  }
  return peering?.range ? 'range' : 'auto';
}

export function newPeeringForm(peering?: VPCPeering): PeeringForm {
  const nonNullable = { nonNullable: true } as const;
  const form: PeeringForm = new FormGroup({
    type: new FormControl<PeeringType>(peering?.type ?? 'internal', nonNullable),
    vpc: new FormControl(peering?.vpc ?? '', { ...nonNullable, validators: [Validators.required, peerValidator] }),
    mode: new FormControl<AddressingMode>(addressingMode(peering), nonNullable),
    range: new FormControl(peering?.range ?? '', {
      ...nonNullable,
      validators: [Validators.required, rangeValidator],
    }),
    localConnectIP: new FormControl(peering?.localConnectIP ?? '', {
      ...nonNullable,
      validators: [Validators.required, localAddressValidator],
    }),
    remoteConnectIP: new FormControl(peering?.remoteConnectIP ?? '', {
      ...nonNullable,
      validators: [Validators.required, remoteAddressValidator],
    }),
    reciprocal: new FormControl(false, nonNullable),
  });
  syncAddressing(form);
  return form;
}

/** Only the fields of the selected addressing mode are enabled, so that the other ones are not validated */
export function syncAddressing(form: PeeringForm) {
  const { mode, range, localConnectIP, remoteConnectIP } = form.controls;
  const toggle = (control: AbstractControl, enabled: boolean) => (enabled ? control.enable() : control.disable());
  toggle(range, mode.value === 'range');
  toggle(localConnectIP, mode.value === 'addresses');
  toggle(remoteConnectIP, mode.value === 'addresses');
}

export function toPeeringInput(form: PeeringForm): PeeringInput {
  const value = form.getRawValue();
  return {
    type: value.type,
    vpc: value.vpc.trim(),
    ...(value.mode === 'range' && { range: value.range.trim() }),
    ...(value.mode === 'addresses' && {
      localConnectIP: value.localConnectIP.trim(),
      remoteConnectIP: value.remoteConnectIP.trim(),
    }),
    ...(value.type === 'internal' && value.reciprocal && { reciprocal: true }),
  };
}

export function uniquePeersValidator(control: AbstractControl): ValidationErrors | null {
  const peers = (control as FormArray<PeeringForm>).controls.map(c => c.controls.vpc.value.trim()).filter(Boolean);
  return new Set(peers).size === peers.length ? null : { uniquePeers: true };
}

// --- Next hops -------------------------------------------------------------------------------------------

const sameAddressing = (a: PeeringAddressing, b: PeeringAddressing) =>
  (a.range ?? '') === (b.range ?? '') &&
  (a.localConnectIP ?? '') === (b.localConnectIP ?? '') &&
  (a.remoteConnectIP ?? '') === (b.remoteConnectIP ?? '');

/**
 * Next hops towards the peer, to use in the static routes. Undefined when the backend picks the addresses and has
 * not done it yet: the peering must be saved first.
 */
export function peeringNextHops(selfEid: string, input: PeeringInput, saved?: VPCPeering): PeeringNextHops | undefined {
  if (saved && saved.vpc === input.vpc && sameAddressing(saved, input)) {
    const { nextHopIPv4, nextHopIPv6 } = saved.link;
    return nextHopIPv4 || nextHopIPv6 ? { ipv4: nextHopIPv4, ipv6: nextHopIPv6 } : undefined;
  }
  if (input.range) {
    const start = parseRange(input.range);
    // The VPC with the lowest ID takes the first address
    return start === undefined || !input.vpc ? undefined : toNextHops(start + (selfEid < input.vpc ? 2 : 1));
  }
  const remote = input.remoteConnectIP ? linkOffset(input.remoteConnectIP) : undefined;
  return remote === undefined ? undefined : toNextHops(remote);
}

/** Whether an IP is in the networks reserved for the links of the peerings, where only a peer can be a next hop */
export function isLinkAddress(ip: string): boolean {
  return IsIPinRange('169.254.0.0/16', ip) || IsIPinRange('fd00:169:254::/112', ip);
}

/** Whether an IP is one of the next hops. IPv6 addresses can be written in several ways, so they are not compared as text */
export function isPeerNextHop(ip: string, { ipv4, ipv6 }: PeeringNextHops = {}): boolean {
  return (!!ipv4 && IsIPinRange(`${ipv4}/32`, ip)) || (!!ipv6 && IsIPinRange(`${ipv6}/128`, ip));
}
