import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProductKaaS } from '@products/00_shared/models/product.model';
import { KaasService } from '@products/00_shared/services/kaas.service';
import { Organization, Project } from '@shared/models/data/organization';
import { StateService } from '@shared/services/state.service';
import { Observable, of, throwError } from 'rxjs';

import { KaasListComponent } from './kaas-list.component';

describe('KaasListComponent', () => {
  let component: KaasListComponent;
  let fixture: ComponentFixture<KaasListComponent>;

  async function setup(clusters: Observable<ProductKaaS[]> = of([])) {
    await TestBed.configureTestingModule({
      imports: [KaasListComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const state = TestBed.inject(StateService);
    state.organization.set({ id: 'org1' } as Organization);
    state.project.set({ id: 'proj1' } as Project);
    spyOn(TestBed.inject(KaasService), 'list').and.returnValue(clusters);

    fixture = TestBed.createComponent(KaasListComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  }

  it('should create', async () => {
    await setup();
    expect(component).toBeTruthy();
  });

  describe('hasOutdatedCluster', () => {
    it('should return true when at least one cluster is outdated', async () => {
      await setup(of([{ outdated: false } as ProductKaaS, { outdated: true } as ProductKaaS]));
      expect(component.hasOutdatedCluster()).toBeTrue();
    });

    it('should return false when no cluster is outdated', async () => {
      await setup(of([{ outdated: false } as ProductKaaS, {} as ProductKaaS]));
      expect(component.hasOutdatedCluster()).toBeFalse();
    });

    it('should return false when there is no cluster', async () => {
      await setup(of([]));
      expect(component.hasOutdatedCluster()).toBeFalse();
    });

    it('should return false when the clusters cannot be loaded', async () => {
      spyOn(console, 'error');
      await setup(throwError(() => new Error('503')));
      expect(component.hasOutdatedCluster()).toBeFalse();
    });
  });
});
