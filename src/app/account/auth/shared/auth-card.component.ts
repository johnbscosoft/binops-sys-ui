import { Component, Input, ViewEncapsulation } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-auth-card',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './auth-card.component.html',
  styleUrls: ['./auth-card.component.scss'],
  encapsulation: ViewEncapsulation.None
})
export class AuthCardComponent {
  @Input({ required: true }) title!: string;
  @Input({ required: true }) description!: string;
  readonly companyName = 'ERISA CLEANING AND REFUSE COLLECTION SERVICES LIMITED';
}
