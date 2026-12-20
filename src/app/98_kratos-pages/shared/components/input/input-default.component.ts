import { Component, inject, Input, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { I18nDirective } from '@kratos-pages/shared/i18n/i18n.directive';
import { I18nService } from '@kratos-pages/shared/i18n/i18n.service';
import { UiNodeInputAttributes, UiNodeMeta, UiText } from '@ory/client';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'spx-auth-input-default',
  imports: [ReactiveFormsModule, I18nDirective, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule],
  templateUrl: './input-default.component.html',
  styleUrls: ['./input.component.scss', './input-default.component.scss'],
})
export class InputDefaultComponent {
  @Input() form!: FormGroup;
  @Input() attributes!: UiNodeInputAttributes;
  @Input() meta!: UiNodeMeta;
  @Input() messages!: UiText[];

  protected i18n = inject(I18nService);
  // Shows a password in clear text. Browsers' own reveal buttons are hidden globally, as Edge's disappears on blur.
  protected revealed = signal(false);
}
