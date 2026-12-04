import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { KaasDetailsInstancesComponent } from './kaas-details-instances.component';

describe('KaasDetailsInstancesComponent', () => {
  let component: KaasDetailsInstancesComponent;
  let fixture: ComponentFixture<KaasDetailsInstancesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [KaasDetailsInstancesComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(KaasDetailsInstancesComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
