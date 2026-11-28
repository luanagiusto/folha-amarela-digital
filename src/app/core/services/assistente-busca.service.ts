import { Injectable } from '@angular/core';
import { Local } from '../models/models';
import { combinaBusca, normalizarTexto, registroDestaque } from '../utils/texto';

export interface ResultadoBuscaIA {
  resposta: string;
  locais: Local[];
  bairroDetectado?: string;
}

const SINONIMOS: Record<string, string[]> = {
  pneu: ['borracharia', 'borracheiro', 'calibragem', 'vulcanizacao', 'remendo'],
  furou: ['borracharia', 'borracheiro', 'pneu furado'],
  borracheiro: ['borracharia', 'pneu'],
  mecanico: ['oficina', 'motor', 'freio', 'suspensao', 'revisao'],
  carro: ['mecanico', 'oficina', 'borracharia', 'bateria'],
  pega: ['bateria', 'eletricista', 'mecanico', 'arranque'],
  liga: ['bateria', 'eletricista', 'mecanico', 'arranque'],
  bateria: ['eletricista', 'alternador', 'arranque'],
  freio: ['mecanico', 'oficina', 'pastilha'],
  guincho: ['socorro', 'reboque', 'mecanico'],
};

@Injectable({ providedIn: 'root' })
export class AssistenteBuscaService {
  /**
   * Busca conversacional com fallback local inteligente.
   * Futuramente, você pode chamar POST /api/busca-ia aqui antes do fallback.
   */
  async buscar(pergunta: string, cidade: string, candidatos: Local[]): Promise<ResultadoBuscaIA> {
    const qNorm = normalizarTexto(pergunta);

    // 1. Detecta se o usuário mencionou algum bairro existente nos cadastros da cidade
    const bairrosUnicos = [...new Set(candidatos.map((l) => l.bairro).filter(Boolean))] as string[];
    const bairroDetectado = bairrosUnicos.find((b) => qNorm.includes(normalizarTexto(b)));

    const poolBairro = bairroDetectado
      ? candidatos.filter((l) => normalizarTexto(l.bairro) === normalizarTexto(bairroDetectado))
      : candidatos;

    // 2. Busca direta ou por expansão de sinônimos
    const termosExpandidos = this.expandirTermos(qNorm);

    const pontuados = (poolBairro.length ? poolBairro : candidatos)
      .map((local) => {
        let pontos = 0;
        if (combinaBusca(local, pergunta)) pontos += 5;

        for (const termo of termosExpandidos) {
          if (combinaBusca(local, termo)) pontos += 2;
        }

        if (bairroDetectado && normalizarTexto(local.bairro) === normalizarTexto(bairroDetectado)) {
          pontos += 3;
        }

        if (registroDestaque(local)) pontos += 1;

        return { local, pontos };
      })
      .filter((item) => item.pontos > 0)
      .sort((a, b) => b.pontos - a.pontos)
      .map((item) => item.local);

    const top3 = pontuados.slice(0, 3);

    if (!top3.length) {
      return {
        resposta: `Ainda não encontrei ninguém para "${pergunta}" em ${cidade}. Você pode tentar outro termo ou indicar um profissional da cidade!`,
        locais: [],
      };
    }

    const trechoBairro = bairroDetectado ? ` no bairro ${bairroDetectado}` : ` em ${cidade}`;
    const resposta =
      top3.length === 1
        ? `Encontrei esta opção${trechoBairro} que pode te ajudar:`
        : `Encontrei ${pontuados.length} opção(ões)${trechoBairro}. Aqui estão as mais indicadas:`;

    return {
      resposta,
      locais: top3,
      bairroDetectado,
    };
  }

  private expandirTermos(fraseNormalizada: string): string[] {
    const palavras = fraseNormalizada.split(/\s+/).filter((p) => p.length > 2);
    const extras = new Set<string>(palavras);

    for (const p of palavras) {
      const sin = SINONIMOS[p];
      if (sin) sin.forEach((s) => extras.add(s));
    }

    return [...extras];
  }
}