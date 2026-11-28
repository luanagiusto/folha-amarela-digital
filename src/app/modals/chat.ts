import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CIDADE_PADRAO, Local } from '../core/models/models';
import { AssistenteBuscaService } from '../core/services/assistente-busca.service';
import { DiretorioService } from '../core/services/diretorio.service';
import { LocaisService } from '../core/services/locais.service';
import { UiService } from '../core/services/ui.service';
import { limparWhatsApp, normalizarTexto, registroAprovado, registroDestaque } from '../core/utils/texto';
import { Modal } from '../shared/modal';

interface OpcaoChat {
  idDoc: string;
  nome: string;
  categoria: string;
  bairro: string;
  destaque: boolean;
  whatsappUrl?: string;
}

interface Msg {
  tipo: 'user' | 'bot';
  texto: string;
  opcoes?: OpcaoChat[];
  termoSemResultado?: string;
}

@Component({
  selector: 'app-modal-chat',
  imports: [Modal, FormsModule],
  template: `
    <app-modal largura="460px">
      <div style="display:flex;flex-direction:column;height:500px;margin:-24px;">
        <div style="background:var(--purple);color:white;padding:16px 56px 16px 20px;border-radius:24px 24px 0 0;">
          <h3 style="font-size:16px;margin:0;"><i class="fas fa-wand-magic-sparkles"></i> Assistente Folha Amarela</h3>
          <small style="opacity:.85;font-size:12px;">Buscando em {{ diretorio.cidade() }}</small>
        </div>

        <div #caixa style="flex:1;padding:16px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;background:var(--input-bg);">
          @for (m of mensagens(); track $index) {
            <div [style.background]="m.tipo === 'user' ? 'var(--purple)' : 'var(--surface)'"
                 [style.color]="m.tipo === 'user' ? 'white' : 'var(--dark)'"
                 [style.align-self]="m.tipo === 'user' ? 'flex-end' : 'flex-start'"
                 [style.border]="m.tipo === 'user' ? 'none' : '1px solid var(--border)'"
                 style="padding:11px 14px;border-radius:16px;max-width:88%;font-size:13px;line-height:1.5;">
              <div>{{ m.texto }}</div>

              @if (m.opcoes?.length) {
                <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
                  @for (op of m.opcoes; track op.idDoc) {
                    <div style="background:var(--input-bg);border:1px solid var(--border);border-radius:12px;padding:10px;">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                        <strong style="font-size:13px;color:var(--dark);">{{ op.nome }}</strong>
                        @if (op.destaque) {
                          <span style="font-size:10px;font-weight:800;color:var(--purple);">★ Destaque</span>
                        }
                      </div>
                      <div style="font-size:12px;color:var(--gray);margin:2px 0 8px;">
                        {{ op.categoria }} · {{ op.bairro }}
                      </div>
                      <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" (click)="abrirPerfil(op.idDoc)"
                                style="font-size:12px;font-weight:700;padding:5px 10px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--dark);cursor:pointer;">
                          Ver perfil
                        </button>
                        @if (op.whatsappUrl) {
                          <a [href]="op.whatsappUrl" target="_blank" rel="noopener noreferrer"
                             style="font-size:12px;font-weight:700;padding:5px 10px;border-radius:8px;background:#25D366;color:white;text-decoration:none;">
                            <i class="fab fa-whatsapp"></i> WhatsApp
                          </a>
                        }
                      </div>
                    </div>
                  }
                </div>
              }

              @if (m.termoSemResultado) {
                <button type="button" (click)="indicar(m.termoSemResultado!)"
                        style="margin-top:10px;font-size:12px;font-weight:700;padding:6px 12px;border-radius:10px;border:none;background:var(--purple);color:white;cursor:pointer;">
                  <i class="fas fa-user-plus"></i> Indicar alguém da cidade
                </button>
              }
            </div>
          }
        </div>

        <div style="padding:12px;background:var(--surface);display:flex;gap:8px;border-radius:0 0 24px 24px;border-top:1px solid var(--border);">
          <input type="search" class="form-control"
                 placeholder="Ex.: meu pneu furou no Centro..."
                 autocomplete="off" style="margin:0;"
                 [(ngModel)]="texto" (keydown.enter)="enviar()">
          <button class="btn-submit" style="margin:0;width:50px;background:var(--purple);color:white;"
                  [disabled]="pensando()" (click)="enviar()">
            <i class="fas fa-paper-plane"></i>
          </button>
        </div>
      </div>
    </app-modal>
  `,
})
export class ModalChat {
  private readonly locais = inject(LocaisService);
  protected readonly diretorio = inject(DiretorioService);
  private readonly assistente = inject(AssistenteBuscaService);
  private readonly ui = inject(UiService);
  private readonly router = inject(Router);
  private readonly caixa = viewChild<ElementRef<HTMLElement>>('caixa');

  protected texto = '';
  protected readonly pensando = signal(false);
  protected readonly mensagens = signal<Msg[]>([
    {
      tipo: 'bot',
      texto: 'Oi! Me conte o que você precisa (ex.: "meu carro não pega no bairro Varginha" ou "preciso de borracheiro").',
    },
  ]);

  protected async enviar() {
    const t = this.texto.trim();
    if (!t || this.pensando()) return;

    this.texto = '';
    this.add({ tipo: 'user', texto: t });
    this.pensando.set(true);

    try {
      const cidade = this.diretorio.cidade();
      const candidatos = this.locais
        .locais()
        .filter(registroAprovado)
        .filter((l) => normalizarTexto(l.cidade || CIDADE_PADRAO) === normalizarTexto(cidade));

      const res = await this.assistente.buscar(t, cidade, candidatos);

      if (res.bairroDetectado) {
        this.diretorio.setBairro(res.bairroDetectado);
      }

      if (res.locais.length) {
        this.add({
          tipo: 'bot',
          texto: res.resposta,
          opcoes: res.locais.map((l) => this.mapearOpcao(l)),
        });
      } else {
        this.add({
          tipo: 'bot',
          texto: res.resposta,
          termoSemResultado: t,
        });
      }
    } finally {
      this.pensando.set(false);
    }
  }

  protected abrirPerfil(idDoc: string) {
    this.ui.fechar();
    this.router.navigate(['/perfil', idDoc]);
  }

  protected indicar(termo: string) {
    this.ui.abrirIndicacao(termo);
  }

  private mapearOpcao(l: Local): OpcaoChat {
    const num = limparWhatsApp(l.whatsapp);
    const msgWpp = encodeURIComponent(`Olá! Encontrei ${l.nome} na Folha Amarela Digital e preciso de ajuda.`);
    return {
      idDoc: l.idDoc,
      nome: l.nome,
      categoria: l.categoria || 'Serviços',
      bairro: l.bairro || 'Centro',
      destaque: registroDestaque(l),
      whatsappUrl: num ? `https://wa.me/55${num}?text=${msgWpp}` : undefined,
    };
  }

  private add(m: Msg) {
    this.mensagens.update((a) => [...a, m]);
    setTimeout(() => {
      const el = this.caixa()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}