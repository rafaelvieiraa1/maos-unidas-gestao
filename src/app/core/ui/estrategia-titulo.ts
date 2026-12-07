import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';

/** Título da aba/leitor de tela: "Registrar Entrega de Cesta | Mãos Unidas Gestão". */
@Injectable()
export class EstrategiaTitulo extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(estado: RouterStateSnapshot): void {
    const titulo = this.buildTitle(estado);
    this.title.setTitle(titulo ? `${titulo} | Mãos Unidas Gestão` : 'Mãos Unidas Gestão');
  }
}
