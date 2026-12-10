import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { GpuClass, NO_GPU } from '@products/00_shared/models/compute/instance/instance';

import { NodeGroupFormComponent } from './node-group-form.component';

const RTX: GpuClass = { id: 'nvidia-rtx-pro-6000-bse', displayName: 'NVIDIA RTX PRO 6000' };
const A100: GpuClass = { id: 'nvidia-a100', displayName: 'NVIDIA A100' };

function groupForm(gpu: string) {
  return new FormGroup({
    name: new FormControl('pool1'),
    nodeRole: new FormControl(''),
    replicas: new FormControl(1),
    cpu: new FormControl(2),
    memory: new FormControl('4Gi'),
    storageClass: new FormControl('default'),
    bootDiskSize: new FormControl(10),
    gpu: new FormControl(gpu),
    networkInterfaceMultiqueue: new FormControl(false),
  });
}

describe('NodeGroupFormComponent', () => {
  let component: NodeGroupFormComponent;
  let fixture: ComponentFixture<NodeGroupFormComponent>;

  async function setup(gpu: string, gpuClassList: GpuClass[]) {
    fixture = TestBed.createComponent(NodeGroupFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('index', 0);
    fixture.componentRef.setInput('group', groupForm(gpu));
    fixture.componentRef.setInput('storageClassList', ['default']);
    fixture.componentRef.setInput('gpuClassList', gpuClassList);
    await fixture.whenStable();
  }

  function gpuSelect(): HTMLElement | null {
    return fixture.nativeElement.querySelector('[data-testid="gpu-select"]');
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NodeGroupFormComponent],
    }).compileComponents();
  });

  it('should create', async () => {
    await setup(NO_GPU, []);
    expect(component).toBeTruthy();
  });

  describe('GPU select', () => {
    it('should be hidden when the AZ has no GPU class', async () => {
      await setup(NO_GPU, []);

      expect(component.gpuOptions()).toEqual([]);
      expect(gpuSelect()).toBeNull();
    });

    it('should offer the AZ classes', async () => {
      await setup(NO_GPU, [A100, RTX]);

      expect(component.gpuOptions()).toEqual([A100, RTX]);
      expect(gpuSelect()).not.toBeNull();
    });

    it('should keep the current class when it is missing from the catalog', async () => {
      await setup('nvidia-h100', [RTX]);

      expect(component.gpuOptions()).toEqual([RTX, { id: 'nvidia-h100', displayName: 'nvidia-h100' }]);
    });

    it('should not duplicate a current class that is in the catalog', async () => {
      await setup(RTX.id, [RTX]);

      expect(component.gpuOptions()).toEqual([RTX]);
    });
  });

  describe('Network multiqueue', () => {
    function checkboxInput(): HTMLInputElement {
      return fixture.nativeElement.querySelector('[data-testid="multiqueue-checkbox"] input');
    }

    it('should be unchecked by default', async () => {
      await setup(NO_GPU, []);

      expect(checkboxInput().checked).toBeFalse();
    });

    it('should set the control when checked', async () => {
      await setup(NO_GPU, []);

      checkboxInput().click();
      await fixture.whenStable();

      expect(component.formGroup().get('networkInterfaceMultiqueue')?.value).toBeTrue();
    });
  });
});
