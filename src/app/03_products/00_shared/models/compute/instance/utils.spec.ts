import { isDoNotBoot } from './utils';
import { DiskElement } from './vmi.model';

describe('isDoNotBoot', () => {
  const cases: { name: string; disks: DiskElement[]; want: boolean[] }[] = [
    {
      name: 'reads a disk without boot order as doNotBoot when another disk has one',
      disks: [{ name: 'a', bootOrder: 1 }, { name: 'b' }, { name: 'c', bootOrder: 2 }],
      want: [false, true, false],
    },
    {
      name: 'reads every disk as bootable when no disk has a boot order',
      disks: [{ name: 'a' }, { name: 'b' }],
      want: [false, false],
    },
    {
      name: 'reads a cdrom with a boot order as bootable',
      disks: [{ name: 'a' }, { name: 'iso', cdrom: { bus: 'sata', readonly: true }, bootOrder: 1 }],
      want: [true, false],
    },
  ];

  cases.forEach(({ name, disks, want }) => {
    it(`should ${name}`, () => {
      expect(disks.map(d => isDoNotBoot(d, disks))).toEqual(want);
    });
  });
});
