import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/services/auth.service';
import { SolicitacoesService } from '../core/services/solicitacoes.service';
import { UiService } from '../core/services/ui.service';
import { limparWhatsApp } from '../core/utils/texto';
import { Modal } from '../shared/modal';

@Component({
  selector: 'app-modal-destaque',
  imports: [Modal, FormsModule, RouterLink],
  template: `
    <app-modal largura="460px">
      <div style="font-size:28px;color:var(--primary);margin-bottom:8px;"><i class="fas fa-star"></i></div>
      <h2>Destacar negócio (Plano Pro)</h2>
      <p class="modal-lead">
        Seu perfil gratuito continua funcionando normalmente. Com o Plano Pro, seu negócio aparece no topo da categoria e da cidade como <strong>Patrocinado</strong>.
        Consulte valores em <a routerLink="/planos" style="color: var(--primary);" (click)="ui.fechar()">Planos para Negócios</a>.
      </p>

      <div class="claim-box">
        <strong>{{ local.nome || 'Negócio' }}</strong>
        <span>Preencha seu contato abaixo para solicitarmos a ativação do destaque no seu perfil.</span>
      </div>

      <div class="form-group" style="margin-top:16px;">
        <label>E-mail para contato</label>
        <input type="email" class="form-control" placeholder="seu@email.com" autocomplete="email"
               [disabled]="enviado()" [(ngModel)]="email">
      </div>

      <div class="form-group">
        <label>WhatsApp para contato</label>
        <input type="tel" class="form-control" inputmode="numeric" placeholder="35999999999"
               [disabled]="enviado()" [(ngModel)]="whatsapp">
      </div>

      <button class="btn-submit" [disabled]="enviado() || ocupando()" (click)="enviar()">
        <i class="fas fa-paper-plane"></i> {{ enviado() ? 'Solicitação enviada' : 'Solicitar destaque' }}
      </button>

      <div class="helper-text" style="min-height:18px;margin-top:8px;">{{ mensagem() }}</div>
    </app-modal>
  `,
})
export class ModalDestaque {
  protected readonly ui = inject(UiService);
  private readonly auth = inject(AuthService);
  private readonly solicitacoes = inject(SolicitacoesService);

  protected readonly local = this.ui.localAtual()!;
  protected email = this.auth.user()?.email ?? '';
  protected whatsapp = limparWhatsApp(this.local.whatsapp ?? '');
  protected readonly mensagem = signal('');
  protected readonly ocupando = signal(false);
  protected readonly enviado = signal(false);

  protected async enviar() {
    if (!this.email.trim() && !limparWhatsApp(this.whatsapp)) {
      return this.mensagem.set('Informe pelo menos um e-mail ou WhatsApp.');
    }

    this.ocupando.set(true);
    this.mensagem.set('Enviando solicitação...');

    try {
      await this.solicitacoes.enviarInteresseDestaque({
        localId: this.local.idDoc,
        nomeLocal: this.local.nome ?? '',
        email: this.email.trim(),
        whatsapp: limparWhatsApp(this.whatsapp),
        userId: this.auth.user()?.uid ?? '',
      });
      this.enviado.set(true);
      this.mensagem.set('Solicitação registrada! Entraremos em contato pelo canal informado.');
    } catch (e) {
      console.error(e);
      this.mensagem.set('Erro ao enviar. Tente novamente em instantes.');
    } finally {
      this.ocupando.set(false);
    }
  }
}