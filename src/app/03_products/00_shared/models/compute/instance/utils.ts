import { DiskElement, Volume } from './vmi.model';

// The controller gives every bootable disk a boot order, so a disk without one is doNotBoot,
// unless no disk has any: the VM was saved before boot orders were set.
export function isDoNotBoot(disk: DiskElement, disks: DiskElement[]): boolean {
  return disk.bootOrder === undefined && disks.some(d => d.bootOrder !== undefined);
}

export function extractVolumeEID(volume: Volume): string {
  if (volume.dataVolume?.name) {
    return volume.dataVolume.name;
  }
  if (volume.persistentVolumeClaim?.claimName) {
    return volume.persistentVolumeClaim?.claimName;
  }

  return volume.name;
}
