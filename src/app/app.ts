import { Component, signal } from '@angular/core';
import { BeybladeHudGeneratorComponent } from './components/beyblade-hud-generator.component' 

@Component({
  selector: 'app-root',
  imports: [BeybladeHudGeneratorComponent],
  templateUrl: './app.html',
  styleUrl: './app.less'
})
export class App {
  protected readonly title = signal('battle-card-generator');
}
