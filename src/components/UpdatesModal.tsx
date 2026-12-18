/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ScrollText, Wrench, X } from 'lucide-react';
import {
  SMT_CURRENT_UPDATE_ID,
  SMT_UPDATE_ID_SPEC,
  parseCentralReportUpdateId,
  parseSmtUpdateId,
} from '../game/updateIds.ts';

export type UpdatesModalFilter = 'fixes' | 'all';

interface UpdatesModalProps {
  isOpen: boolean;
  initialFilter?: UpdatesModalFilter;
  onClose: () => void;
}

export interface UpdateEntry {
  uid: string;
  version: string;
  label: string;
  title: string;
  category?: string;
  statusLabel?: string;
  registeredAt?: string;
  isFix?: boolean;
  items: string[];
}

export const GAME_UPDATES: UpdateEntry[] = [
  {
    uid: 'GEW.12.C.1634.7EA',
    version: '18/12/2026 · 16:34',
    label: 'Sistema · Gerenciador do Ecossistema WazzimaGiygg',
    title: 'Correção dos mapas para verificar se há defeitos em suas configurações',
    category: 'Sistema',
    statusLabel: 'Publicado',
    registeredAt: '18/12/2026, 16:34',
    isFix: true,
    items: [
      'Auditoria e correção automática de 359 mapas HEX com hitboxes de Cano Warp deslocadas em 1 bloco (verticais e horizontais), restaurando todos os warps que eram descartados silenciosamente.',
      'Novo módulo de diagnóstico de mapas no Portal Administrativo Burocrata verificando dimensões, spawn do Mário, alinhamento de warps, objetivos finais, saídas conectoras e integridade topológica dos 18 mundos e submundos.',
      'Parser e validador endurecidos para realinhar hitboxes de warps deslocadas em JSONs importados, reconhecer todos os pisos de bioma e exportar relatórios completos de diagnóstico em JSON.',
    ],
  },
  {
    uid: 'SMT.12.C.1631.7EA',
    version: '18/12/2026 · 16:31',
    label: 'Sistema · Super Mario TypeScript',
    title: 'Implementação de sandbox para usuários editarem seus mapas com exportação JSON',
    category: 'Sistema',
    statusLabel: 'Publicado',
    registeredAt: '18/12/2026, 16:31',
    items: [
      'Novo Sandbox de Mapas acessível diretamente pelo menu principal (sem necessidade de login), permitindo criar mapas do zero, clonar fases existentes ou importar arquivos .json.',
      'Editor visual interativo com pincéis de blocos, biomas, canos, inimigos, itens, objetivos, desfazer/refazer, aba de configurações completas e editor JSON bruto com validação em tempo real.',
      'Verificação ao vivo de defeitos com correção automática em 1 clique, teste imediato no jogo, cópia rápida e exportação direta dos mapas para arquivo .json.',
    ],
  },
  {
    uid: 'GEW.10.C.1043.7EA',
    version: '16/12/2026 · 10:43',
    label: 'Sistema · Gerenciador do Ecossistema WazzimaGiygg',
    title: 'Dados Digitais de Sons Digitais Ultra HD (.xa, .str, .dat, .pak, .iso, .vb, .seq, .vh)',
    category: 'Sistema',
    statusLabel: 'Publicado',
    registeredAt: '16/12/2026, 10:43',
    items: [
      'Implementação de decodificadores e banco digital de sons digitais nível .xa, .str, .dat, .pak, .iso, .vb, .seq e .vh com ou sem combinação com os arquivos .midi.',
      'Opção dedicada de Áudio Digital Ultra HD nas Configurações permitindo alternar entre Combinado (.MIDI + Digital), Digital Puro (sem .MIDI) ou Desativado para uso apenas do .midi.',
      'Suporte direto a importação e prévia de fluxos CD-XA (.xa/.str), cabeçalhos e corpos VAB/VAG (.vh/.vb), sequências pQES (.seq) e contêineres (.dat/.pak/.iso).',
    ],
  },
  {
    uid: 'SMT.10.C.1040.7EA',
    version: '16/12/2026 · 10:40',
    label: 'Sistema · Super Mario TypeScript',
    title: 'Dados Digitais de Sons Digitais Ultra HD (.spc, .brr, .sf2) com .MIDI',
    category: 'Sistema',
    statusLabel: 'Publicado',
    registeredAt: '16/12/2026, 10:40',
    items: [
      'Implementação de dados digitais de sons digitais nível .spc, .brr e .sf2 com combinação com os arquivos .midi em qualidade Ultra HD no motor SoundEngine.',
      'Decodificação autêntica de blocos BRR ADPCM de 9 bytes com interpolação gaussiana SNES S-DSP, extração de amostras SRCN de snapshots .spc e leitura de bancos SoundFont 2 RIFF/sfbk (.sf2).',
      'Opção de áudio Ultra HD nas Configurações que pode ser desativada a qualquer momento para uso exclusivo apenas do .midi.',
    ],
  },
  {
    uid: 'SMT.C.C.2204.7EA',
    version: '12/12/2026 · 22:09',
    label: 'Sistema · Editor MIDI SNES Avançado',
    title: 'Deixar editor MIDI mais poderoso',
    category: 'Sistema',
    statusLabel: 'Publicado',
    registeredAt: '12/12/2026, 22:09',
    items: [
      'Adicionado histórico completo Desfazer/Refazer (Ctrl+Z / Ctrl+Y) com até 40 etapas e atalho Barra de Espaço para tocar/pausar a composição.',
      'Novas ferramentas de composição na pauta: seletor de Acordes (Nota Única, Tríade Maior, Tríade Menor, Power Chord 5ª e Oitava), guia visual de Escala Harmônica (Dó Maior / Pentatônica / Menor) e duração estendida até 1/2 nota.',
      'Mixer de reprodução em tempo real com Mudo (M) e Solo (S) separados para Melodia, Baixo/Acompanhamento e Bateria SPC700, além de controle de Intensidade (Velocidade) e humanização.',
      'Operações por compasso (Duplicar, Copiar/Colar, Limpar Compasso e preenchimento rápido de Grooves de Bateria e Linha de Baixo), transposição de oitava (±12), zoom horizontal da grade e salto rápido de compasso.',
    ],
  },
  {
    uid: 'SMT.C.C.2120.7EA',
    version: '12/12/2026 · 21:25',
    label: 'Sistema · Tela Cheia Exclusiva do Cenário',
    title: 'Implementação de tela cheia, para apenas o cenário do jogo',
    category: 'Sistema',
    statusLabel: 'Publicado',
    registeredAt: '12/12/2026, 21:25',
    items: [
      'A tela cheia agora foca exclusivamente no cenário do jogo em 100% da janela, ocultando barras externas, molduras e HUD superior fora do canvas.',
      'O HUD retrô interno dentro do próprio canvas permanece visível durante as fases, junto de um botão discreto para sair da tela cheia (ou via ESC).',
    ],
  },
  {
    uid: 'SMT.C.C.2117.7EA',
    version: '12/12/2026 · 21:22',
    label: 'Sistema · Qualidade Gráfica HD e ULTRA HD',
    title: 'Implementação de aprimoramento dos gráficos para HD e ULTRAHD',
    category: 'Sistema',
    statusLabel: 'Publicado',
    registeredAt: '12/12/2026, 21:22',
    items: [
      'Novo seletor de Qualidade Gráfica nas Configurações e menu rápido com três modos: Clássico (256x240), HD (1024x960 · 4x) e ULTRA HD (2048x1920 · 8x).',
      'Nos modos HD e ULTRA HD, textos, gradientes, partículas, efeitos de luz/brilho e o mapa de renderização são desenhados com alta definição mantendo a nitidez fiel dos sprites e a física exata.',
    ],
  },
  {
    uid: 'SMT.C.C.210852.7EA',
    version: '12/12/2026 · 21:14',
    label: 'Sistema · Modo World (Castelos Concluídos)',
    title: 'Impedir que o personagem entre no castelo depois de ter passado',
    category: 'Sistema',
    statusLabel: 'Publicado',
    registeredAt: '12/12/2026, 21:14',
    items: [
      'Após derrotar o chefe e concluir um castelo no Modo World, o nó do castelo passa a ficar marcado como concluído e com entrada bloqueada.',
      'O personagem continua podendo caminhar pelas estradas que passam pelo castelo para avançar aos próximos mundos, recebendo aviso claro caso tente reentrar.',
    ],
  },
  {
    uid: 'SMT.C.C.2108.7EA',
    version: '12/12/2026 · 21:13',
    label: 'Sistema · Modo World (Demolição do Castelo)',
    title: 'Implementação de animação do personagem destruindo o castelo depois de passar por ele',
    category: 'Sistema',
    statusLabel: 'Publicado',
    registeredAt: '12/12/2026, 21:13',
    items: [
      'Ao retornar ao mapa do Modo World depois de passar por um castelo, o personagem executa uma animação de salto e explosão demolindo a fortaleza com tremor de tela, nuvens de poeira, estilhaços e efeito sonoro dedicado.',
      'Após a demolição, o castelo permanece visualmente em ruínas no mapa e o painel de salvar nos slots aparece automaticamente ao fim da sequência.',
    ],
  },
  {
    uid: 'SMT.C.C.2107.7EA',
    version: '12/12/2026 · 21:12',
    label: 'Sistema · Modo World (Abertura Clássica SMW)',
    title: 'Implementação de animação de entrada no jogo no modo World',
    category: 'Sistema',
    statusLabel: 'Publicado',
    registeredAt: '12/12/2026, 21:12',
    items: [
      'Adicionada a abertura clássica estilo Super Mario World ao entrar no Modo World: cortina íris circular, aterrissagem animada do herói com faíscas douradas, faixa do mundo e fanfarra retrô.',
    ],
  },
  {
    uid: 'SMT.B.C.FA.0846',
    version: 'SMT.B.C.FA.0846',
    label: 'Super Mario TypeScript · Novo Padrão de IDs de Updates',
    title: 'Definição de novos ID de updates "Super Mario TypeScript"',
    items: [
      'Definido o novo padrão oficial de identificação de updates "Super Mario TypeScript": SMT + (O dia em hexadecimal) + (O mês em hexadecimal) + (Frase referente ao Update) + (Horário do registro HHMM).',
      'Versão: SMT.<DIA_HEX>.<MÊS_HEX> (por exemplo, dia 11 em hexadecimal = B e mês 12 em hexadecimal = C formam SMT.B.C); combinando a frase referente ao update ("FA") e o horário do registro ("0846") obtém-se SMT.B.C.FA.0846.',
      'Integrado gerador, validador e leitor automático do padrão SMT no histórico de atualizações do jogo.',
    ],
  },
  {
    uid: 'R1.08.MIDI.ED',
    version: '10/12/2026',
    label: 'Correção · Editor MIDI & Pauta Estendida (256 Compassos)',
    title: 'Estabilidade Web Audio e Pauta de Até 4.096 Passos no Editor de MIDI',
    isFix: true,
    items: [
      'O editor de MIDI agora desconecta nós e encerra vozes de áudio antigas ao parar ou fechar, usando um agendador sincronizado pelo relógio de áudio para eliminar trepidações e falhas de reprodução após múltiplos ciclos de edição.',
      'Capacidade da pauta ampliada para até 256 compassos (4.096 passos) com renderização horizontal virtualizada, suporte a atalhos de mais/menos compassos, acompanhamento automático da agulha e indicador de duração para comportar arquivos MIDI longos importados sem perda de fluidez.',
    ],
  },
  {
    uid: 'R1.08.6I.02',
    version: 'R1.08.6I.02',
    label: 'Ciclo R1.08 · Expansão World, Debug Total & Modo Livre (-18)',
    title: 'Ciclo de Updates Versão R1.08',
    items: [
      'Ciclo de updates versão R1.08 consolidando os novos mundos e entradas alternativas do Modo World (R1.08.OM.02), todos os itens do Editor no Modo Debug (R1.08.H1.02) e o filtro etário com Princesa Peach (-18) (R1.08.1N2.02).',
    ],
  },
  {
    uid: 'R1.08.OM.02',
    version: 'R1.08.OM.02',
    label: 'Modo World · Novos Mundos 8 e 9 + Entradas Alternativas',
    title: 'Mais Mapas no Modo World e Novas Entradas Secundárias / Canos de Atalho',
    items: [
      'Adicionados 4 novos mundos jogáveis ao Modo World (Mundo 8, Submundo 8, Mundo 9 e Submundo 9), expandindo a campanha para 18 mapas interconectados (9 mundos principais + 9 submundos).',
      'Adicionadas saídas secretas inéditas nos Mundos 6 e 7 para acessar o Submundo 6 e o Submundo 7, além de entradas secundárias (#01/#02) e canos warp alternativos (toEntranceId) em 15 fases do Modo World.',
    ],
  },
  {
    uid: 'R1.08.H1.02',
    version: 'R1.08.H1.02',
    label: 'Debug · Catálogo Completo do Editor no Modo Debug',
    title: 'Todos os Itens, Blocos, Canos, Portas, Plataformas e 40 Inimigos do Editor no Modo Debug',
    items: [
      'Catálogo do Modo Debug ampliado para incluir todos os itens, blocos de efeito e terreno, canos simples e warp, portas de mansão fantasma, plataformas móveis, Moeda W, checkpoint, bandeira final, entrada secundária, borracha e todos os 40 inimigos e chefes do Editor.',
      'Adicionado seletor direto por categoria na barra do Modo Debug para escolher qualquer item instantaneamente ou alternar pelos botões e teclas [ / ].',
    ],
  },
  {
    uid: 'R1.08.1N2.02',
    version: 'R1.08.1N2.02',
    label: 'Acessibilidade · Verificação de Idade (-18) & Princesa Peach',
    title: 'Substituição pela Princesa Peach, Filtro de Expressões e Power-Up Femboy Desativado (-18)',
    items: [
      'Adicionada seleção de faixa etária ao iniciar o jogo (-18 ou 18+) e opção manual nas Configurações para substituir "Princesa Femboy" por "Princesa Peach".',
      'Quando o usuário escolhe menor de 18 anos (-18) ou ativa o Modo Livre, expressões inapropriadas/sugestivas são filtradas em menus, diálogos e créditos e o power-up Femboy é completamente desativado.',
    ],
  },
  {
    uid: 'R1.13.SNES.ULTRA',
    version: 'R1.13.SNES.ULTRA',
    label: 'Áudio · Motor Sintetizador MIDI Ultra S-DSP (128 Vozes)',
    title: 'Sintetizador MIDI Super Nintendo Elevado ao Nível de Estúdio S-DSP + Chorus Estéreo',
    items: [
      'Polifonia dobrada de 64 para 128 vozes simultâneas com roubo inteligente por prioridade musical (protegendo melodia e baixo sobre notas de acompanhamento e bateria).',
      'Nova matriz de Chorus Estéreo Dual-LFO no bus S-DSP, somada a wavetables BRR de 48 harmônicos, filtro de formantes vocais/metais, camada sub-harmônica e modulação FM de 3 operadores para sinos e fantasias.',
      'Suporte avançado a MIDI padrão: RPN 00/00 para alcance dinâmico de Pitch Bend (±1 a ±24 semitons), CC 93 (Chorus), CC 74 (Brilho do Filtro), Aftertouch de Canal (0xD0) e capacidade ampliada para até 10.000 notas em trilhas locais/SMF.',
      'Novo modo de ambiência SINFÔNICO no Eco S-DSP e interruptor ULTRA SYNTH (ON/OFF) nas Opções de Áudio para máxima profundidade orquestral.',
    ],
  },
  {
    uid: 'R1.07X.76.00',
    version: 'R1.07X.76.00',
    label: 'Ciclo R1.07X · Atualização Consolidada & Elenco Completo de Monstros',
    title: 'Ciclo de Updates Versão R1.07X + Todos os 40 Monstros nos Créditos Finais',
    items: [
      'Ciclo de updates versão R1.07X consolidando melhorias de áudio 16-bit (R1.07.SJ.00), expansão hexadecimal com +255 mapas secundários (R1.07.LD.00) e o novo Compositor MIDI estilo Mario Paint (R1.07.1D9.00).',
      'Apresentação de monstros nos créditos finais ampliada de 20 para todos os 40 inimigos e chefes do jogo, com ajuste dinâmico de escala no pedestal para sprites grandes (Bowser, Bowser Jr., Boom Boom, Thwomp, Pokey e Chain Chomp).',
    ],
  },
  {
    uid: 'R1.07.1D9.00',
    version: 'R1.07.1D9.00',
    label: 'Editor · Compositor de Trilhas MIDI (Estilo Mario Paint)',
    title: 'Editor de Trilhas MIDI Integrado com Carimbos SNES, Criação do Zero, Importação e Exportação .MID',
    items: [
      'Novo Compositor MIDI SNES acessível diretamente na barra do Editor de Fases e no painel BGM .MIDI.',
      'Grade musical interativa C3–C6 + faixas de bateria SPC700 (Canal 9) com 12 carimbos temáticos de instrumentos (Cogumelo, Flor, Estrela, Moeda, Yoshi, Goomba, Koopa, Boo, Pena, Casco, Bloco [?] e Bomba).',
      'Permite compor músicas do zero, carregar temas de exemplo ou trilhas do jogo, importar arquivos .mid / .midi, ouvir em loop com cabeçote animado, aplicar direto na fase ou exportar arquivo .mid binário.',
    ],
  },
  {
    uid: 'R1.07.LD.00',
    version: 'R1.07.LD.00',
    label: 'Expansão · +255 Mapas Secundários Hexadecimais (0300–03FE)',
    title: 'Mais 255 Mapas Hexadecimais Adicionais Editáveis no Editor de Fases e Modo World',
    items: [
      'Adicionados 255 novos mapas secundários em hexadecimal (0300.json até 03FE.json) cobrindo todos os 13 biomas com arquiteturas variadas, warps encadeados e conformidade com as regras R1.16.PX.4.',
      'Catálogo hexadecimal do Editor de Fases, Carregador de Templates, Seletor SMB3 e alvos de Cano/Porta Warp expandidos com seção dedicada para os 255 Mapas Secundários (0300–03FE).',
    ],
  },
  {
    uid: 'R1.07.SJ.00',
    version: 'R1.07.SJ.00',
    label: 'Áudio · Refino 16-Bit das 18 Trilhas .MIDI do Jogo',
    title: 'Aprimoramento Multi-Timbral de Todos os Arquivos .MIDI para Qualidade 16 Bits SNES S-DSP',
    items: [
      'Todas as 18 trilhas .mid padrão do repositório (overworld, desert, snow, sky, forest, volcano, night, sunset, star_world, ghost_house, castle, bonus, starman, underground, underwater e credits) foram refinadas em SMF Formato 1.',
      'Adicionados bancos de instrumentos GM/SNES dedicados por bioma, contra-melodia harmônica, panorâmica estéreo (CC 10), modulação de vibrato (CC 1), envio de eco S-DSP (CC 91) e percussão completa no canal 9 SPC700.',
    ],
  },
  {
    uid: 'R1.12.SNES.SP',
    version: 'R1.12.SNES.SP',
    label: 'Gráficos · Sprites 16-Bit no Padrão Super Nintendo (SMW / All-Stars)',
    title: 'Remasterização Completa de Jogadores, Inimigos, Cenários, Canos, Blocos e Itens em Estilo SNES',
    items: [
      'Personagens jogáveis (Mario, Luigi e Wazzimagiygg em todos os poderes, carregando objetos e montados no Yoshi) aprimorados com contornos escuros #181018, macacão azul royal com botões dourados, luvas brancas, brilhos no boné e recolorização fiel com preservação de sombreado.',
      'Inimigos clássicos (Goomba, Koopa, Red Koopa, Paratroopa, Hammer Bro, Piranha Plant, Blooper, Cheep-Cheep, Bullet Bill, Bowser e Podoboo) redesenhados com pixel art 16-bit sombreada em múltiplos tons e contornos nítidos estilo Super Mario World / All-Stars.',
      'Blocos, pisos (Overworld, Caverna, Subaquático, Grama, Terra, Areia, Neve, Gelo, Madeira, Musgo, Nuvem, Rocha Vulcânica), Blocos [?], Canos cilíndricos com brilho metálico em 5 tons, Itens, Castelo e partículas reexportados nos 488 PNGs do SpriteAtlas.',
    ],
  },
  {
    uid: 'R1.11.SNES.MIDI',
    version: 'R1.11.SNES.MIDI',
    label: 'Áudio · Sintetizador MIDI SNES S-DSP / SPC700 (64 Vozes)',
    title: 'Motor MIDI no Padrão Super Nintendo com Wavetables BRR, FM 2-Op e Eco Estéreo Cruzado',
    items: [
      'Novo sintetizador SNES S-DSP: 27 timbres dedicados com banco de wavetables Fourier suavizadas (Piano Acústico, Piano Elétrico, Cravo, Sinos FM, Órgão Litúrgico/Rock, Violão/Guitarra Limpa/Distorção Overdrive, Baixos Slap/Fingered/Synth, Cordas/Pizzicato/Harpa, Tímpanos, Coro, Orchestra Hit, Metais, Sax/Palhetas, Flauta/Ocarina, Leads Pulse/Saw, Fantasia, Étnico, Steel Drum e FX).',
      'Processador S-DSP estéreo com eco cruzado em retroalimentação estilo SPC700 (modos Desligado, SNES Clássico e Caverna selecionáveis nas Configurações), filtro de calor DAC, vibrato LFO com atraso (CC 1 Modulação) e envio individual de eco (CC 91) para até 64 vozes simultâneas.',
      'Kit de bateria SPC700 remodelado no canal 9 com bumbo sub+estalo, caixa com esteira e ressonância, palmas em 3 taps, pratos/chimbaus metálicos por ondas inarmônicas, cowbell duplo e percussão latina.',
    ],
  },
  {
    uid: 'R1.09.ST.2',
    version: 'R1.09.ST.2',
    label: 'Novidade · Sound Test (Estilo Sonic 2) nas Opções',
    title: 'Teste de Músicas e Fanfarras com Seletor Retrô nas Configurações',
    items: [
      'Adicionado o painel Sound Test (Estilo Sonic 2) dentro de Configurações → Áudio Retrô com seletor numérico hexadecimal (*00 a *13), setas ◀ ▶, lista rápida das 20 faixas e botões TOCAR / PARAR.',
      'Reproduz todas as 16 músicas do jogo (Overworld, Caverna, Aquático, Castelo, Mansão, Deserto, Neve, Céu, Floresta, Vulcão, Noite, Pôr do Sol, Star World, Bônus, Starman e Créditos) mais 4 fanfarras clássicas, exibindo fonte (.MID com BPM/duração ou 8-BIT).',
      'Ao fechar as Configurações, a prévia para automaticamente no menu ou restaura a trilha original da fase em andamento.',
    ],
  },
  {
    uid: 'R1.08.UP.MIDI',
    version: 'R1.08.UP.MIDI',
    label: 'Correção & Áudio · Uploads na Nuvem Blindados + Sintetizador MIDI Polifônico',
    title: 'Envio de Mapas (Comunidade & Burocrata) Corrigido e Reprodutor MIDI Multi-Timbral',
    isFix: true,
    items: [
      'Uploads para a Comunidade e World Online corrigidos: regras do Firestore permitem atualizar registros legados por burocratas verificados, compactação de blocos omitindo atributos padrão (sem ultrapassar 1 MB), suporte a saídas por cano e mensagens de erro claras em português.',
      'Reprodutor MIDI aprimorado: parser compatível com Program Change (General MIDI), bateria dedicada no canal 9, Pedal de Sustain (CC 64), Panorâmica Estéreo (CC 10), Volume/Expressão (CC 7/11), Pitch Bend e orçamento expandido para até 6.000 notas em trilhas locais.',
      'Sintetizador Web Audio multi-timbral com 10 famílias de instrumentos (piano, sino FM, órgão, cordas dedilhadas, baixo, pad de cordas, metais/palhetas, flauta, synth lead e bateria sintetizada), palco estéreo, reverb de sala procedural e compressor master anti-clipping.',
    ],
  },
  {
    uid: 'R1.07.WM.720',
    version: 'R1.07.WM.720',
    label: 'Expansão · Todos os Mapas do Modo World em Largura Máxima (45 Telas) + Novos Inimigos',
    title: 'Mundos 1–7, Submundos 1–7, Palácios de Botão e Fases de Bioma Expandidos para 720 Colunas com Novos Oponentes',
    items: [
      'Todas as fases jogáveis do Modo World (Mundos 1–7, Submundos 1–7, todos os 5 Palácios de Botão, a saída 0200 e os 8 Biomas 0115..011C) foram maximizadas para o limite máximo de 720 colunas (45 telas / 11.520 px), com 3 checkpoints e 4 Moedas W distribuídas ao longo da travessia.',
      'Cada bioma recebeu os novos monstros e oponentes temáticos: Galoomba, Shy Guy, Para-Goomba, Pokey, Wiggler, Spike Top, Swoop, Urchin, Torpedo Ted, Bob-omb, Fuzzy, Chain Chomp, Lakitu, Magikoopa, Koopatrol, Fire Bro, Boomerang Bro, Sumo Bro, além de guardiões Boom Boom e Bowser Jr. nos bastiões e castelos.',
      'Preservação integral das regras R1.16.PX.4 (power-ups exclusivos de blocos [!]), passagens secretas com Chave/Fechadura, canos de saída de água/mansão e limites de armazenamento na nuvem.',
    ],
  },
  {
    uid: 'R1.06.EN.20',
    version: 'R1.06.EN.20',
    label: 'Expansão · 10 Mais Inimigos & Oponentes no Jogo e no Editor (Total: 40)',
    title: 'Novos Clássicos, Irmãos Elementais, Armadilhas Espinhosas e Bowser Jr. como Novo Oponente Chefe',
    items: [
      'Clássicos e blindados de patrulha: Galoomba (vira de cabeça para baixo ao pisar e pode ser carregado ou chutado), Shy Guy (patrulheiro de beiradas), Koopatrol (elmo blindado que resiste a pisão comum e bolas de fogo, virando casco no golpe de Capa) e Chain Chomp (corrente fixa com investida agressiva).',
      'Trio elemental dos Bros e armadilhas de órbita: Fire Bro (lança bolas de fogo quicantes), Boomerang Bro (arremessa bumerangues que retornam em arco, rebatíveis pela Capa), Sumo Bro (2 HP com pisão sísmico e ondas duplas de fogo), Fuzzy (espinho orbital livre) e Urchin (ouriço marinho para fases aquáticas).',
      'Novo Oponente Chefe: Bowser Jr. (4 HP), que alterna entre baforadas de fogo, saltos agressivos e giro no casco espinhoso após sofrer dano, recompensando 3500 pontos — todos disponíveis no Editor de Fases, no Menu Debug e nos Modos de Jogo.',
    ],
  },
  {
    uid: 'R1.05.EN.10',
    version: 'R1.05.EN.10',
    label: 'Expansão · 10 Novos Inimigos & Oponentes no Jogo e no Editor',
    title: 'Novos Inimigos Clássicos, Armadilhas Táticas e Mini-Chefe no Modo Infinito, 7 Fases e Editor',
    items: [
      'Novos inimigos blindados e de terreno: Spike Top (imune a pisão comum e bolas de fogo, quica com Spin Jump), Pokey (cacto alto de 32px), Para-Goomba (perde as asas ao ser pisado) e Wiggler (fica furiosa e rápida após o primeiro pisão).',
      'Novos atacantes táticos e aéreos: Bob-omb (acende o pavio ao pisar, pode ser carregada/chutada e explode blocos e inimigos próximos), Swoop (morcego de caverna que mergulha do teto), Lakitu (voa na nuvem lançando Spinys) e Magikoopa (dispara projéteis mágicos teleguiados rebatíveis com a Capa).',
      'Novos desafios aquáticos e de castelo: Torpedo Ted (submarino veloz subaquático) e Boom Boom (mini-chefe com 3 HP que investe, salta e gira em contra-ataque), todos disponíveis na aba Inimigos do Editor e no menu Debug.',
    ],
  },
  {
    uid: 'R1.04.LG.1',
    version: 'R1.04.LG.1',
    label: 'Conformidade · Regras da LGPD e Marco Civil da Internet',
    title: 'Adequação Legal e Técnica à LGPD (Lei 13.709/2018) e ao Marco Civil da Internet (Lei 12.965/2014)',
    isFix: true,
    items: [
      'Novo Painel LGPD & Marco Civil acessível pela tela inicial, pausa e Opções com regras detalhadas, inventário completo de dados e aviso destacado de consentimento.',
      'Consentimento granular e revogável: modo "Apenas Essencial" bloqueia gravações opcionais no navegador, apaga registros locais opcionais e oculta foto/nome público.',
      'Direitos do titular (Art. 18 LGPD): exportação portátil em JSON, limpeza local e exclusão completa na nuvem (perfil, fases da comunidade e trilhas MIDI).',
      'Segurança e Moderação (LGPD Art. 46 & Marco Civil Arts. 10/19/21): mascaramento de e-mail na UI/logs, filtro automático contra e-mail/CPF/HTML em textos públicos, botão de denúncia no Modo Comunidade e salas WebSocket em RAM volátil sem retenção de IP ou histórico.',
    ],
  },
  {
    uid: 'R1.03.I0.5',
    version: 'R1.03.I0.5',
    label: 'Correção · Remoção do Bug da Vida Infinita (Infinito & 7 Fases)',
    title: 'Bloqueio Completo de Vidas Infinitas e Imortalidade Vazada nos Modos Infinito e das 7 Fases',
    isFix: true,
    items: [
      'Corrigido o bug que mantinha vidas infinitas ou 99 vidas ao iniciar ou jogar o Modo Infinito e o Modo das 7 Fases após usar o Editor com Imortalidade ou o Menu de Desenvolvedor.',
      'Os Modos Infinito e das 7 Fases agora forçam estritamente contagem finita de vidas até o Game Over, desativando a alternância de Vidas Infinitas no menu de trapaças e bloqueando exibição indevida de "x∞" no HUD.',
    ],
  },
  {
    uid: 'R1.03.OP.5',
    version: 'R1.03.OP.5',
    label: 'Correção · Enriquecimento Completo Estilo Lunar Magic no Editor',
    title: 'Validador de Jogabilidade, Modo Água Global, Sem Tempo, Parallax Layer 2, Régua Hex, Busca Rápida, Entradas Secundárias (#01..#32) e Operações de Tela',
    isFix: true,
    items: [
      'Novo Validador de Jogabilidade (VALIDAR) em estilo Lunar Magic: verifica Meta, Spawn do Mário (soterrado/sobre abismo), Bowser sem Machado, pares Chave/Fechadura e destinos Warp com botão "Ir (X,Y)" direto para o ponto no mapa.',
      'Novas flags de Header e Entrada estilo Lunar Magic: Modo Água Global (nado subaquático e tonalidade azul em qualquer tema), Sem Tempo ("---"), Parallax do Layer 2 (Normal, Fixo 0x, Rápido 1.85x) e Olhar Inicial (Direita/Esquerda) em Início (Mário).',
      'Novos utilitários de produtividade no Editor: Régua de Coordenadas Hex (0x) sobre o canvas, Inverter Inimigos da Tela e Moedas ↔ Blocos Giratórios por Tela, Busca Rápida na Paleta e Guia de Atalhos (? LM).',
      'Entradas Secundárias (#01..#32), operações por Tela (+Tela, -Tela, Trocar Txx ↔ Tyy, Chão/Teto/Paredes), Auto-Scroll, Vento, Gelo, Escuro (Layer 3), Gradiente de Céu, painéis STATS e JSON/HEX.',
    ],
  },
  {
    uid: 'R1.02.18D.4',
    version: 'R1.02.18D.4',
    label: 'Correção · Nuvem .MIDI (JSON → .midi) & Padrões do Repositório',
    title: 'Upload e Seleção em Nuvem de Trilhas .MIDI (JSON Compiladas para .midi) e MIDIs Padrão por Fase',
    isFix: true,
    items: [
      'Novo sistema de upload em nuvem (Firebase) para arquivos .mid / .midi armazenados em JSON, selecionáveis individualmente por mapa no Editor de Fases e no Editor de Mundos.',
      'Na execução do mapa, a trilha selecionada na nuvem é baixada em JSON, compilada para o formato binário padrão .midi e executada automaticamente — voltando com segurança ao som padrão caso esteja ausente ou indisponível.',
      'Arquivos .mid padrão adicionados para as trilhas de todas as fases do jogo (overworld, cavernas, água, castelo, casa fantasma, biomas, bônus, estrela e créditos), com fallback imediato para a trilha sintetizada padrão na ausência dos arquivos.',
    ],
  },
  {
    uid: 'R1.02.1L4.4',
    version: 'R1.02.1L4.4',
    label: 'Correção · Switch Azul Móvel & Moedas/Blocos ao Morrer',
    title: 'Switch Azul Desaparece Após o Primeiro Uso no Cenário e Não Prende Mais Moedas Dentro de Blocos ao Morrer',
    isFix: true,
    items: [
      'Corrigido o bug ao morrer com o Switch Azul móvel ativo: os tijolos temporários convertidos por moedas agora são revertidos imediatamente antes do respawn, eliminando moedas presas dentro de blocos sólidos.',
      'O Switch Azul móvel agora desaparece após ser pressionado pela primeira vez e permanece consumido no cenário durante toda a tentativa da fase.',
    ],
  },
  {
    uid: 'R1.26.N9.1',
    version: 'R1.26.N9.1',
    label: 'Correção · Fase JSON + Música .MIDI no Modo World',
    title: 'Vinculação Direta de Fases JSON a Arquivos .MIDI para Reprodução no Modo World',
    isFix: true,
    items: [
      'As fases exportadas/importadas em JSON agora permitem vincular arquivos .mid / .midi diretamente aos nós do Modo World (tanto pelo Editor de Fases quanto pelo inspetor do Editor de Mundos SMB3).',
      'Ao entrar ou reiniciar uma fase vinculada no Modo World (incluindo Palácios e sub-áreas por Hex), o jogo carrega a fase JSON e inicia automaticamente a trilha .MIDI vinculada.',
      'Suporte seguro ao envio combinado de Fase .JSON + .MIDI para o World Online (Firebase) sem gerar arrays aninhados nos documentos de mundo.',
    ],
  },
  {
    uid: 'R1.26.N9.0',
    version: 'R1.26.N9.0',
    label: 'Correção · Entrada no Mapa (Início Mário) e BGM .MIDI (Testes)',
    title: 'Configuração de Entrada Normal ou Saída de Cano na Ferramenta Início (Mário) e Importador Experimental de BGM .MIDI',
    isFix: true,
    items: [
      'A ferramenta Início (Mário) no Editor agora traz configuração direta de como o personagem entra no mapa: Normal (Padrão) ou Saída de Cano (↑ Sobe, ↓ Desce, → Direita, ← Esquerda), com marcador visual no canvas e botão "Criar Cano no Início".',
      'Novo importador de arquivos .mid / .midi no Editor de Fases para usar trilhas MIDI convertidas como BGM do mapa (recurso em fase de testes), com botão de prévia sonora e salvamento completo em JSON e Firebase.',
    ],
  },
  {
    uid: 'R1.31.MW.1',
    version: 'R1.31.MW.1',
    label: 'Correção · Fases Maiores e Únicas em Todo o Modo World',
    title: 'Todas as Fases dos Mundos 2–7, Submundos 1–7, Biomas (0115..011C) e Palácios Reconstruídas com Tamanho Expandido e Layouts Exclusivos',
    isFix: true,
    items: [
      'Todas as 42 fases dos Mundos 2–7 e Submundos 1–7 foram expandidas de 76–88 colunas para 164–222 colunas (alcançando o porte completo das fases do Mundo 1), com 5 atos distintos por fase, checkpoints centrais, moedas W, plataformas móveis, blocos giratórios e caixas de mensagem.',
      'As 8 fases de bioma (Deserto 0115, Neve 0116, Céu 0117, Floresta 0118, Vulcão 0119, Noite 011A, Pôr-do-Sol 011B e Star World 011C) agora possuem arquiteturas totalmente independentes e únicas entre si (170–196 colunas).',
      'Os Palácios de Botão Verde, Vermelho, Rosa e Azul (128–146 colunas) também ganharam circuitos de obstáculos distintos e progressivos.',
    ],
  },
  {
    uid: 'R1.31.CR.1',
    version: 'R1.31.CR.1',
    label: 'Novidade · Créditos Finais após Resgatar a Princesa Femboy',
    title: 'Sequência Completa de Créditos Finais com Jornada pelos Biomas, Castelo WikiWorldWeb e Elenco de Monstros',
    items: [
      'Após resgatar a Princesa Femboy (Campanha 7-5 ou Castelo Final do Modo World w7-5-castelo), WazzimaGiygg e Princesa Femboy montada no Yoshi atravessam todos os 13 biomas do jogo enquanto os créditos oficiais sobem na tela.',
      'Chegada triunfal ao Castelo "WikiWorldWeb" com jogadores de cores e tamanhos variados comemorando e exibindo a faixa gigante "OBRIGADO!".',
      'Desfile completo de todos os 20 monstros do jogo com sprites animados, nomes e tela final "Fim", com suporte a aceleração 4x (segurar Espaço) e atalho para continuar.',
    ],
  },
  {
    uid: 'R1.30.U7.1',
    version: 'R1.30.U7.1',
    label: 'Correção · Editor Lunar Magic Enriquecido para o Modo World',
    title: 'Editor Estilo Lunar Magic Aprimorado com Diagnóstico, Bioma Editável e Exportação JSON Direta para o Modo World',
    isFix: true,
    items: [
      'Adicionado painel de diagnóstico ao vivo para o Modo World (inspectLevelForWorldMode) validando Meta/Machado, Código Hexadecimal, Rótulo de Bioma e ponto inicial do jogador diretamente no Editor.',
      'Novo botão dedicado "Exportar JSON p/ Modo World" no cabeçalho do Editor e campo editável de Rótulo de Bioma (biomeLabel) preservado em JSON e Firebase.',
      'Incluídos 3 novos carimbos rápidos Lunar Magic (Ponte Giratória, Checkpoint + Caixa de Mensagem e Meta + Castelo SMW) e edição direta de caixas de mensagem já posicionadas no mapa.',
    ],
  },
  {
    uid: 'R1.30.FV.1',
    version: 'R1.30.FV.1',
    label: 'Correção · Estandarte da Penúltima Fase (7-4)',
    title: 'Corrigida a Exibição do Estandarte de Finalização na Penúltima Fase do Mundo 7 (7-4 — Trono Sombrio)',
    isFix: true,
    items: [
      'Corrigida a verificação do poste de chegada no motor do jogo: fases com temática de castelo que não possuem machado (como 7-4 / w7-4-trono) agora exibem normalmente o portal SMW com estandarte móvel e contagem de pontos.',
      'Castelos de chefe com machado (axe) continuam preservando o comportamento clássico da ponte e do chefe.',
    ],
  },
  {
    uid: 'R1.30.TD.1',
    version: 'R1.30.TD.1',
    label: 'Correção · Mapas 3x Maiores no Editor (Até 720 Colunas)',
    title: 'Largura Máxima de Mapas Triplicada no Editor de Fases, JSON e Nuvem (De 240 para 720 Colunas / 45 Telas)',
    isFix: true,
    items: [
      'O Editor de Fases, importação/exportação JSON e validação de mapas na nuvem agora aceitam fases de até 720 colunas (11.520px — 45 telas horizontais), o triplo do limite anterior.',
      'Adicionadas predefinições rápidas de largura (incluindo 480, 660 e 720 colunas), parsing de coordenadas hexadecimais X expandido até 720 e barra de navegação de telas (T00..T44) com rolagem horizontal.',
    ],
  },
  {
    uid: 'R1.24.MG.8',
    version: 'R1.24.MG.8',
    label: 'Correção · Caixa de Mensagens SMW (Até 127 Caracteres)',
    title: 'Novo Bloco Caixa de Mensagens (message_block) Editável até 127 Caracteres no Editor e Interativo no Jogo',
    isFix: true,
    items: [
      'Adicionada a Caixa de Mensagens de Super Mario World (message_block) no Editor de Fases, no Modo Debug e no motor do jogo, permitindo gravar mensagens de até 127 caracteres por bloco.',
      'Ao bater por baixo na Caixa de Mensagens durante a fase, a ação pausa temporariamente exibindo a caixa de diálogo retrô no estilo SMW com quebra automática de linhas.',
      'No Editor, é possível definir a mensagem antes de posicionar ou clicar diretamente em uma caixa existente no mapa para editar seu texto com contador em tempo real (xx/127).',
    ],
  },
  {
    uid: 'R1.26.22M.0',
    version: 'R1.26.22M.0',
    label: 'Correção · Condições de Entrada e Regras Dinâmicas de Fase',
    title: 'Condições de Entrada nas Fases (Yoshi, Power-Up, Interruptor [!] e Moedas) com Efeitos Dinâmicos',
    isFix: true,
    items: [
      'Adicionado sistema de regras condicionais na entrada de fases (entryConditions): verifique se o jogador entrou com/sem Yoshi, com certo Power-Up, com ou sem o Interruptor [!] (Amarelo/Verde/Vermelho/Rosa/Azul) acionado, ou com uma quantidade mínima/máxima de moedas.',
      'Quando as condições são atendidas, efeitos automáticos alteram a fase na hora: Sem Moedas (no_coins), Todas as Moedas Viram Blocos (coins_to_blocks — Tijolo, Bloco Sólido ou Bloco Giratório), Sem Power-Ups (no_powerups), Blocos Viram Moedas, Remover Yoshis, Inimigos Mais Rápidos, Gravidade Lunar e Tempo pela Metade.',
      'Editor de Fases atualizado com painel "Condições de Entrada da Fase (R1.26.22M.0)" para criar regras combinadas, simular entrada (Yoshi / Power-Up / Moedas / [!] Amarelo) ao testar a fase e aviso no HUD quando as condições são ativadas.',
    ],
  },
  {
    uid: 'R1.24.RV.8',
    version: 'R1.24.RV.8',
    label: 'Correção · Blocos Giratórios no Ar (SMW Turn Block)',
    title: 'Blocos que Alternam/Giram no Ar Temporariamente e Quebram com o Pulo Carpado (Spin Jump)',
    isFix: true,
    items: [
      'Adicionado o Bloco Giratório SMW (turn_block) ao motor do jogo, ao Editor de Fases e ao Modo Debug.',
      'Ao ser atingido por baixo, o Bloco Giratório alterna e gira no ar por 4 segundos (240 frames) ficando atravessável durante a rotação, com proteção anti-aprisionamento caso o jogador esteja dentro do bloco ao término do giro.',
      'Ao cair sobre o Bloco Giratório sólido usando o Pulo Carpado (Spin Jump / tecla S ou A), o bloco se estilhaça em fragmentos com efeito sonoro e quique acrobático contínuo.',
    ],
  },
  {
    uid: 'R1.26.2LH.0',
    version: 'R1.26.2LH.0',
    label: 'Correção · Super Mario TypeScript World Online (Testes)',
    title: 'Novo Modo Super Mario TypeScript World Online (Versão em Testes) com Mapas em Nuvem por Burocratas',
    isFix: true,
    items: [
      'Adicionado o modo em testes Super Mario TypeScript World Online na tela inicial, carregando mundos, submundos e fases oficiais de Super Mario World diretamente da nuvem Firebase.',
      'Controle rigoroso de publicação no banco de dados: apenas contas Google autorizadas como burocratas nas regras de segurança podem enviar ou atualizar mapas oficiais na nuvem, sem expor credenciais no cliente.',
      'Plaqueta e indicadores visuais dedicados no Overworld SMB3 sinalizando o modo World Online e o estado dos mapas publicados.',
    ],
  },
  {
    uid: 'R1.26.1PJ.0',
    version: 'R1.26.1PJ.0',
    label: 'Correção · Consulta em Nuvem & Notificação de Mapa Ausente',
    title: 'Abertura Prioritária em Nuvem no World Online com Notificação Direta ao Burocrata Quando o Mapa Não Existir',
    isFix: true,
    items: [
      'Ao entrar no World Online, selecionar qualquer fase ou atravessar canos/portas de warp no modo online, o jogo consulta diretamente o mapa correspondente no Firebase Firestore.',
      'Quando o mapa esperado ainda não estiver salvo na nuvem, o jogo interrompe a abertura com segurança e exibe uma notificação indicando o arquivo esperado e a chave do mapa para que o burocrata faça o upload.',
      'Burocratas autenticados podem enviar o mapa padrão do repositório em 1 clique ou selecionar um arquivo .json personalizado tanto pelo aviso quanto pelo Editor e pelo Overworld.',
    ],
  },
  {
    uid: 'R1.26.2E.0',
    version: 'R1.26.2E.0',
    label: 'Recurso · Lunar Magic Completo, 3 Biomas & 6 Novos Inimigos',
    title: 'Editor Estilo Lunar Magic Enriquecido, Novos Biomas (Noite, Pôr-do-Sol e Star World) e 6 Inimigos SMW',
    items: [
      'Editor de Fases ampliado com ferramenta Linha (atalho L com pré-visualização Bresenham), edição por Camadas (Tudo / Apenas Blocos / Apenas Entidades), carimbos rápidos Lunar Magic (escadaria 4×4, arco de moedas, ponte musical, combo [!] e par Chave + Fechadura) e botão "Copiar Tela Txx".',
      'Adicionados 3 novos biomas jogáveis e musicais (Hex 011A Noite Estrelada, Hex 011B Pôr-do-Sol e Hex 011C Star World) e 2 novas paletas de tabuleiro SMB3 para mundos (Noite e Star World).',
      'Adicionados 6 novos inimigos inspirados em Super Mario World com IA e física próprias: Spiny (protegido contra pulo comum, vulnerável ao Pulo Carpado), Buzzy Beetle (imune a fogo), Monty Mole (salta em perseguição), Chargin’ Chuck (3 pontos de vida e investida), Rex (2 pisões) e Thwomp (esmagador vertical).',
    ],
  },
  {
    uid: 'R1.24.AE.8',
    version: 'R1.24.AE.8',
    label: 'Correção · Novos Blocos, Biomas no World & Fase por Hex (SMB3)',
    title: 'Novos Blocos (Grama, Terra e Biomas), 5 Novos Temas no Modo World e Atribuição de Fases por Hexadecimal (SMB3)',
    isFix: true,
    items: [
      'Adicionados 11 novos blocos no Editor de Fases e no motor do jogo: Grama (grass_ground), Terra (dirt), Areia (sand_ground), Arenito (sandstone_brick), Neve (snow_ground), Gelo (ice_block com física escorregadia), Madeira (wood_plank), Pedra Musgo (moss_stone), Nuvem Sólida (cloud_block), Rocha Vulcânica (obsidian_brick) e Bloco Musical (note_block com quique vertical e efeito sonoro).',
      'Adicionados 5 novos tipos de fases e paletas de mapa no Modo World e no Editor: Deserto (Hex 0115), Neve (Hex 0116), Céu (Hex 0117), Floresta (Hex 0118) e Vulcão (Hex 0119), com cenários parallax exclusivos, trilhas musicais próprias, paletas de tabuleiro SMB3 (Neve, Céu, Floresta) e mundos/submundos enriquecidos.',
      'Nova opção estilo Super Mario Bros. 3 no Editor de Fases e no Editor do Mundo para escolher e inserir exatamente qual fase (pelo código Hexadecimal, incluindo mapas do catálogo e fases personalizadas com Hex definido) será usada em cada nó do Modo World.',
    ],
  },
  {
    uid: 'R1.26.1J9.0',
    version: 'R1.26.1J9.0',
    label: 'Correção · 7 Mundos + 7 Submundos (JSON & Lunar Magic)',
    title: 'Todos os 7 Mundos e 7 Submundos Definidos por Arquivos JSON de Coordenadas e Edição Estilo Lunar Magic',
    isFix: true,
    items: [
      'Adicionados todos os 7 Mundos Principais (M1–M7) e 7 Submundos interligados (S1–S7) em arquivos JSON individuais de coordenadas (world-1..7.json e subworld-1..7.json) e pacote unificado world-map.json, com portais bidirecionais Mundo ↔ Submundo.',
      'Editor do Mundo atualizado com modos de camadas estilo Lunar Magic: Camada Níveis & Portais, Camada 1 (Terreno & Cenário arrastável), Camada 2 (Rotas Retas & Eventos), grade 25×20 com snap, leitura ao vivo de coordenadas e painel direto para editar o JSON de cada mundo ou submundo.',
      'Suporte completo para importar, exportar e editar JSON individual de um único mundo/submundo ou o pacote completo dos 14 mapas tanto no Editor do Mundo quanto direto na tela do Modo World.',
    ],
  },
  {
    uid: 'R1.26.280.0',
    version: 'R1.26.280.0',
    label: 'Correção · Editor do Mundo (SMB3), Mundo JSON & Funções Lunar Magic',
    title: 'Editor do Mundo Editável via JSON no Estilo Super Mario Bros. 3 (Caminhos Retos) e Novas Funções Lunar Magic',
    isFix: true,
    items: [
      'Novo Editor do Mundo integrado ("MUNDO (SMB3)") dentro do Editor de Fases para criar e editar ilhas, nós de fases/castelos/palácios, decorações, rotas por chave e linhas retas ortogonais, com exportação, importação e aplicação direta no Modo World via arquivo JSON.',
      'Modo World remodelado para carregar a estrutura diretamente do JSON editável (world-map.json) e exibir o mapa no estilo tabuleiro clássico de Super Mario Bros. 3 com quadrados numerados, cantoneiras, grade pixelada e caminhos exclusivamente por linhas retas.',
      'Novas funções Lunar Magic no Editor de Fases: Deslocar Mapa (←/→/↑/↓), Espelhar Horizontalmente (↔), Substituir Blocos em Massa, Limpar Tela Atual, Navegador Rápido de Telas (T00..Txx) com "Testar Desta Tela", Direção Inicial de Inimigos (◀/▶), Gravidade Lunar (Baixa), Travar Retorno da Câmera e atalhos rápidos de teclado (B, R, G, I, M, V, E, +/-).',
    ],
  },
  {
    uid: 'R1.25.21X.9',
    version: 'R1.25.21X.9',
    label: 'Correção · Modo World & Rotas / Canos',
    title: 'Preservação do Modo World em Mudança de Tela por Cano e Abertura de Caminhos / Rotas Alternativas',
    isFix: true,
    items: [
      'Corrigido o erro na Caverna (W-2) e em qualquer fase do Modo World com cano ou porta para outra tela (como o mapa Hex 0200): ao trocar de tela, o jogo agora preserva o Modo World e o nó de origem, concluindo a fase corretamente sem voltar ao modo tradicional/infinito.',
      'Qualquer fase vencida no Modo World abre automaticamente o caminho para a próxima fase da ilha, enquanto chaves e fechaduras abrem rotas alternativas mantendo todas as configurações originais das fases.',
      'Reiniciar ou perder vidas após atravessar um cano para outra tela no Modo World também mantém o jogador na fase correta do Modo World (e testes no Editor retornam corretamente ao fluxo personalizado).',
    ],
  },
  {
    uid: 'R1.25..1O7.9',
    version: 'R1.25..1O7.9',
    label: 'Recurso · Fases na Nuvem & Modo Comunidade',
    title: 'Upload de Fases JSON no Firebase com Login Google e Novo Modo Comunidade',
    isFix: true,
    items: [
      'Adicionado upload de fases na nuvem pelo Firebase Firestore com autenticação via Login Google, tanto para fases criadas no Editor ("Publicar Nuvem") quanto para arquivos JSON (.json / .smb.json).',
      'Criado o novo Modo Comunidade na tela inicial e nas opções, permitindo buscar, filtrar por bioma, baixar JSON e jogar fases publicadas por outros jogadores.',
      'Contadores automáticos de partidas e conclusões, edição de cópia no Editor e exclusão segura pelo próprio autor.',
    ],
  },
  {
    uid: 'R1.25.145.9',
    version: 'R1.25.145.9',
    label: 'Correção · Bullet Bill',
    title: 'Desaparecimento do Bullet Bill Após Passar Pela Tela Sem Congelar ao Voltar',
    isFix: true,
    items: [
      'Corrigido o erro em que o Bullet Bill ficava congelado em cena quando o jogador voltava a tela após ele passar pelos limites da câmera.',
      'Após atravessar e sair da tela, o Bullet Bill é encerrado e removido automaticamente da fase, impedindo que reapareça parado ao recuar.',
    ],
  },
  {
    uid: 'R1.24.12X.8',
    version: 'R1.24.12X.8',
    label: 'Correção · Botões Azul e Ciano',
    title: 'Bloqueio de Reaparecimento de Botões Azul e Ciano Antes da Morte (Exceto Palácios)',
    isFix: true,
    items: [
      'Quando um Botão Azul ou Botão Ciano é acionado durante uma fase comum, esse botão não pode mais reaparecer (via retorno de subárea/cano/porta, abismo ou modo debug) até que o personagem morra na fase.',
      'Ao morrer e renascer na fase (ou iniciar uma nova fase), o bloqueio é reiniciado e os botões voltam a aparecer normalmente.',
      'Exceção aplicada aos Palácios dos Botões (Amarelo, Verde, Vermelho, Rosa e Azul), onde os botões continuam podendo aparecer normalmente mesmo após acionados.',
    ],
  },
  {
    uid: 'R1.19.35S.7',
    version: 'R1.19.35S.7',
    label: 'Correção · Seed & Chunks (Infinito e 7 Fases)',
    title: 'Sistema de Seed Repetível e PRNG nos 5 Biomas (Modo Infinito e Modo 7 Fases)',
    isFix: true,
    items: [
      'Ciclo do Modo Infinito ampliado para os 5 biomas completos: 1 Overworld → 2 Caverna → 3 Água → 4 Mansão dos Fantasmas (com Boo, Dry Bones e Porta de saída externa) → 5 Castelo com Bowser.',
      'Modo das 7 Fases (Singleplayer 7 Mundos × 5 fases): Overworld, Caverna, Água, Mansão dos Fantasmas e Castelo agora utilizam o mesmo sistema de Seed + algoritmo PRNG (Mulberry32) para gerar mundos inteiros inéditos a cada novo jogo ou entrada em mapa.',
      'Nenhuma vez os mapas serão iguais: cada nova partida ou chamada direta gera uma nova Seed exclusiva que alimenta todos os blocos, abismos, plataformas, canos, portas e inimigos dos 5 biomas.',
      'Streaming sob demanda por Chunks (16 colunas por pedaço) no Modo Infinito e geração completa por chunks no Modo 7 Fases, mantendo seletor/campo de Seed em Configurações e exibição da Seed na tela de apresentação da fase.',
    ],
  },
  {
    uid: 'R1.19.5RT.7',
    version: 'R1.19.5RT.7',
    label: 'Correção · Lista Hex & Warps JSON',
    title: 'Lista de Fases por Hexadecimal, Mapas JSON no Repositório e Canos Laterais/Verticais estilo Lunar Magic',
    isFix: true,
    items: [
      'Adicionada Lista de Fases por Hexadecimal (0105 Overworld W-1, 00C5 Subsolo, 0106–0114 Mundo/Palácios, 00D0–00D1 no arquivo multi-mapa world-hex-maps.json e 00D2.json) configurável diretamente no Editor para abrir e editar mapas JSON do Modo World.',
      'Canos Warp (↓, →, ← laterais/horizontais) e Portas de Mansão agora permitem programar destino em código Hexadecimal JSON, coordenadas (Hex X, Hex Y) e o tipo de entrada no destino (Normal ou saindo por Cano ↑/↓/→/←).',
      'O Header da Fase no Editor passou a incluir Código HEX da fase e Tipo de Entrada (Entrando normalmente ou Entrando por Cano com direção configurável).',
      'Fallback automático de segurança: quando um cano ou porta aponta para um código hexadecimal JSON inválido ou inexistente, o jogo redireciona automaticamente para a 1ª fase do Overworld (W-1 · 0105).',
    ],
  },
  {
    uid: 'R1.19.1BM.7-lunar-magic',
    version: 'R1.19.1BM.7',
    label: 'Recurso · Editor Lunar Magic',
    title: 'Editor de Fases Enriquecido com Ferramentas Estilo Lunar Magic (SMW ROM Hack)',
    isFix: true,
    items: [
      'Novas ferramentas de edição em lote no Editor de Fases: Pincel, Retângulo (preenchimento/apagamento por arraste), Balde de Tinta (Flood Fill), Conta-gotas (e Alt+Clique) e Copiar/Colar Região (carimbo com blocos, moedas e inimigos).',
      'Guias de Tela estilo Lunar Magic (divisões azuis T00, T01... a cada 16 colunas), controle de camadas (Telas, Sprites e marcadores de Saídas/Warps) e Minimapa interativo clicável/arrastável para navegar pela fase inteira.',
      'Painel Header & Paleta: escolha livre de música da fase, fundo Layer 2 Bônus, cor de céu com paleta SMW, limite de tempo, multiplicador de velocidade dos inimigos, presets de terreno e inserção/remoção de colunas (+Col / -Col) deslocando todo o mapa.',
      'Novos objetos SMW e Inspetor de Saídas: Canos Warp ↓/→ conectando a qualquer mapa ou tela com edição de coordenadas (X, Y), Moedas W (até 4 por fase), Checkpoint Midway Gate com fita, Bloco Bônus SMW, decorações de castelo, plataforma oscilante e os 5 Switch Palaces.',
    ],
  },
  {
    uid: 'R1.19.1BM.7',
    version: 'R1.19.1BM.7',
    label: 'Correção · Portas de Mansão',
    title: 'Portas Exclusivas de Mansões Fantasmas Para Outros Mapas e Saída Para Fora da Mansão',
    isFix: true,
    items: [
      'Adicionadas portas interativas (pressionar Cima) exclusivas para fases com tema Mansão Fantasma — tanto na jogabilidade quanto no Editor de Fases (aba Itens & Canos, com bloqueio nos demais temas).',
      'As portas podem levar a outro mapa/subárea ou levar o personagem "fora da mansão" (área externa isolada com céu aberto, música de superfície e o ponto final com bandeira e castelo), incluindo as Mansões Fantasmas oficiais (World 1-3 e W-4).',
    ],
  },
  {
    uid: 'R1.19.1KI.7',
    version: 'R1.19.1KI.7',
    label: 'Correção · Cano Superfície & Editor',
    title: 'Transição de Cano da Água Para Outra Tela na Superfície e Cano de Retorno à Superfície no Editor',
    isFix: true,
    items: [
      'Nas fases da água (World 2-2, W-3 do Modo World, Modo Sem Fim e 7 Mundos), o cano final agora isola a tela subaquática da área seca final, realizando a transição suave "em outra tela" da superfície com céu aberto e música da superfície.',
      'Adicionado o pincel "Cano Superfície (Fim)" na aba Itens do Editor de Fases, permitindo inserir um cano que leva o jogador de volta à superfície já próximo ao poste final da fase.',
    ],
  },
  {
    uid: 'R1.19.SB.6',
    version: 'R1.19.SB.6',
    label: 'Recurso · Botão Select SMW',
    title: 'Botão Select Para Sair de Fases Já Passadas no Modo World e Usar Power-Up da Carteira',
    isFix: false,
    items: [
      'Adicionado o botão SELECT nos controles táteis (barra inferior e sobreposição), nas teclas V / Tab do teclado e no botão Select do gamepad.',
      'Durante a fase, pressionar SELECT solta manualmente o Power-Up armazenado na Carteira (Reserve Box) no topo da tela para o personagem coletar.',
      'No Modo Super Mario World, pausar (P / Esc / Pausa) e usar SELECT permite sair da fase de volta ao Overworld apenas em fases já concluídas anteriormente.',
    ],
  },
  {
    uid: 'R1.19.ML.6',
    version: 'R1.19.ML.6',
    label: 'Correção · Bloqueio de Modo & Editor',
    title: 'Bloqueio de Troca de Modo e Editor de Fases Após Iniciar a Partida',
    isFix: true,
    items: [
      'Após iniciar uma partida em modo Normal (Clássico), Modo World ou 7 Fases (Singleplayer), a troca de modo de jogo, seleção de fase em Configurações e abertura do Editor de Fases ficam bloqueadas.',
      'Exceções mantidas: o acesso à troca de modo e ao Editor de Fases continua liberado quando o Modo Desenvolvedor estiver ativo ou quando o jogador estiver utilizando/testando o próprio Editor de Fases.',
    ],
  },
  {
    uid: 'R1.19.BM.6',
    version: 'R1.19.BM.6',
    label: 'Recurso · Música & Fundo Bonus/Palácio',
    title: 'Música Exclusiva de Bonus Stage Aplicada Também aos Palácios de Botão com Fundo Bônus',
    isFix: false,
    items: [
      'Adicionada uma nova trilha sonora chiptune exclusiva e alegre para o Bonus Stage.',
      'Todos os Palácios Interruptores (Amarelo, Verde, Vermelho, Rosa e Azul) agora reproduzem a mesma música do Bonus Stage e utilizam o fundo clássico em índigo com losangos da sala bônus.',
    ],
  },
  {
    uid: 'R1.19.BS.6',
    version: 'R1.19.BS.6',
    label: 'Correção · Bonus Stage',
    title: 'Finalização Suave e Correta no Bonus Stage (Solo, Mapa SMW e Multiplayer)',
    isFix: true,
    items: [
      'Ao bater o 9º bloco no ar, o personagem agora pousa suavemente até o chão/blocos antes de encerrar a sala bônus, em vez de ficar congelado suspenso no ar.',
      'Quando o tempo da sala bônus termina, a fase agora executa a sequência normal de conclusão com mensagem, fechamento em íris circular e transição limpa, em vez de cortar bruscamente.',
      'Corrigida a finalização do Bonus Stage no modo Multiplayer e no Mapa do Super Mario World, mantendo espera segura por colegas na sala e reinício consistente.',
    ],
  },
  {
    uid: 'R1.19.KH.6',
    version: 'R1.19.KH.6',
    label: 'Correção · Animação de Chave SMW',
    title: 'Animação de Fim de Fase na Fechadura Aproximada ao Super Mario World Original',
    isFix: true,
    items: [
      'Ao encostar a Chave no Buraco de Chave, a chave desliza e gira suavemente para dentro da fechadura antes de travar com faíscas douradas.',
      'Substituída a íris circular simples pelo fechamento clássico em formato de fechadura (cabeça circular + haste trapezoidal com borda dourada) centralizado no emblema que amplia na tela, acompanhado por uma fanfarra exclusiva de Saída Secreta.',
      'Eliminado o flash para a tela clara após concluir a fechadura: a transição mantém o blackout contínuo e o personagem visível dentro da janela até sair da fase.',
    ],
  },
  {
    uid: 'R1.19.1CU.5',
    version: 'R1.19.1CU.5',
    label: 'Recurso · Pulo Carpado SMW',
    title: 'Pulo Carpado (Spin Jump) em Tecla Dedicada para Quicar em Fantasmas/Espinhos e Sair do Yoshi',
    isFix: true,
    items: [
      'Adicionado o Pulo Carpado clássico do Super Mario World nas teclas dedicadas C ou Q (e botão C nos controles táteis / Y no controle): o personagem gira 360° no ar com o efeito sonoro original.',
      'Durante o Pulo Carpado é possível quicar em segurança sobre fantasmas (Boo), Piranha Plants, Dry Bones, Bowser e futuros inimigos/blocos com espinhos sem sofrer dano.',
      'Pressionar a tecla de Pulo Carpado montado no Yoshi (no chão ou no ar) faz o personagem saltar girando para fora da sela, exatamente como no Super Mario World original.',
    ],
  },
  {
    uid: 'R1.19.29D.5',
    version: 'R1.19.29D.5',
    label: 'Recurso · Saída Secreta SMW',
    title: 'Cano Secreto em W-1 com Subsolo, Chave e Fechadura para Abrir o Palácio Amarelo',
    isFix: true,
    items: [
      'No modo Super Mario World, concluir W-1 pelo poste normal agora desbloqueia apenas W-2 (Caverna), mantendo o Palácio Interruptor Amarelo trancado até descobrir a saída secreta.',
      'Um dos canos de W-1 leva a um subsolo secreto contendo uma Chave e um Buraco de Chave (além de cano de retorno): segure Corrida para pegar a Chave e levá-la até a Fechadura para abrir o caminho até o Palácio Interruptor Amarelo.',
    ],
  },
  {
    uid: 'R1.19.14C.5',
    version: 'R1.19.14C.5',
    label: 'Correção · Bonus Stage',
    title: 'Bonus Stage dos 100 Pontos Concede o Power-Up Selecionado no Lugar da Vida',
    isFix: true,
    items: [
      'No Bonus Stage liberado ao alcançar 100 pontos no poste final, selecionar um bloco quando ele exibe um power-up (Cogumelo, Flor de Fogo, Pena, Tanooki ou Laço Femboy) no lugar da vida 1-UP agora equipa o power-up correspondente no personagem (e guarda reservas na carteira, mantendo o poder ao avançar de fase).',
    ],
  },
  {
    uid: 'R1.19.1GX.5',
    version: 'R1.19.1GX.5',
    label: 'Recurso · Objetos SMW',
    title: 'Chaves, Buracos de Chave, Botões Móveis (Azul/Ciano) e Carregamento de Cascos',
    isFix: true,
    items: [
      'Agora é possível segurar e carregar Chaves, Botões Móveis (Azul e Ciano) e cascos parados de Koopa mantendo o botão de Corrida pressionado, soltando ou chutando ao soltar o botão (igual ao Super Mario World original).',
      'Botão Móvel Azul transforma temporariamente as moedas próximas em blocos sólidos e depois reverte em moedas; Botão Móvel Ciano transforma inimigos próximos em moedas coletáveis (exceto o boss final do castelo).',
      'Levar uma Chave até o Buraco de Chave destranca a fechadura com a transição clássica de conclusão da fase.',
    ],
  },
  {
    uid: 'R1.19.SQ.6',
    version: 'R1.19.SQ.6',
    label: 'Correção · Visual SMW',
    title: 'Poste de Fim de Fase Refinado com Visual Clássico do Super Mario World',
    isFix: true,
    items: [
      'Redesenhado o poste duplo de fim de fase com estética 2.5D inspirada no Super Mario World original: pilares cilíndricos segmentados, cúpulas metálicas com colar dourado, viga superior em perspectiva com brasão e pedestal firme apoiado no chão.',
      'O pilar frontal agora é desenhado em camada à frente do personagem e acompanha a fita xadrez branco-e-dourada animada junto com marcadores de pontuação mais legíveis.',
    ],
  },
  {
    uid: 'R1.19.F5.6',
    version: 'R1.19.F5.6',
    label: 'Correção · Castelo SMW',
    title: 'Nomeação do 1º Boss do Primeiro Castelo de Johannnnes89 (Lorde Ignis Koopa)',
    isFix: true,
    items: [
      'O chefe do primeiro castelo de Johannnnes89 (W-5) agora possui nome próprio oficial: "Lorde Ignis Koopa", exibido no Mapa Overworld, na placa de identificação dentro da batalha e nos diálogos de vitória.',
    ],
  },
  {
    uid: 'R1.16.1RZ.4',
    version: 'R1.16.1RZ.4',
    label: 'Recurso · Expansão SMW',
    title: 'Yoshi Adicionado ao Modo Debug e Editor de Fases (Bloqueado em Castelos)',
    isFix: true,
    items: [
      'Adicionado o Yoshi com montaria completa, ataque de língua para engolir inimigos e itens, salto para desmontar e absorção de dano com fuga.',
      'Enquanto o Super Mario World segue em expansão, o Yoshi só pode ser encontrado e usado pelo Modo Debug ou pelo Editor de Fases. Se houver tentativa de inseri-lo ou spawná-lo dentro de qualquer castelo, ele não será spawnado.',
    ],
  },
  {
    uid: 'R1.16.21Z.4',
    version: 'R1.16.21Z.4',
    label: 'Correção · Switch Palaces',
    title: 'Palácios Switchers Verde, Vermelho, Rosa e Azul (Acesso Exclusivo Modo Desenvolvedor)',
    isFix: true,
    items: [
      'Adicionados os 4 novos Palácios Interruptores (Verde, Vermelho, Rosa e Azul) com interruptores gigantes próprios e seus respectivos blocos "[!]": Verde (Pena), Vermelho (Flor de Fogo), Rosa (Laço Femboy) e Azul (Tanooki).',
      'Como o Modo Super Mario World ainda está em expansão, esses 4 palácios não aparecem no mapa comum e só podem ser acessados pela opção "Ir até a fase específica" dentro da Página do Desenvolvedor.',
    ],
  },
  {
    uid: 'R1.16.GT.4',
    version: 'R1.16.GT.4',
    label: 'Correção · Poste SMW',
    title: 'Poste de Pontos Exige Acertar o Cursor (Fita Móvel) na Altura Exata',
    isFix: true,
    items: [
      'Igual ao Super Mario World original, o jogador só recebe os pontos do poste final quando o personagem atinge exatamente a altura em que o cursor (fita amarela móvel) estiver posicionado.',
      'Se atravessar o poste acima ou abaixo do cursor sem tocá-lo, a fase continua normalmente até o castelo, porém a fita permanece intacta e nenhum ponto é adicionado à carteira.',
    ],
  },
  {
    uid: 'R1.16.AC.4',
    version: 'R1.16.AC.4',
    label: 'Recurso · Motor',
    title: 'Sistema de Conquistas com Metas e Recompensas no Motor do Jogo',
    isFix: true,
    items: [
      'Implementado sistema completo de rastreamento de conquistas no GameEngine para marcos como "Caçador de Goombas" (10 Goombas), "Velocista" (concluir fase em menos de 60 segundos), moedas, blocos, moedas W e chefes.',
      'Desbloquear conquistas concede automaticamente pontos bônus e vidas extras, exibe notificação animada em tempo real e salva o progresso localmente.',
    ],
  },
  {
    uid: 'R1.16.PX.4',
    version: 'R1.16.PX.4',
    label: 'Correção · Fases',
    title: 'Remoção das Caixas de Power-Up Exceto Blocos [!] do Modo Super Mario World',
    isFix: true,
    items: [
      'Removidas todas as caixas de power-up de blocos "?" e tijolos secretos em todas as fases, geradores procedurais, importação, modo debug e paleta do editor.',
      'Mantidas exclusivamente as caixas do tipo "[!]" do Modo Super Mario World (exclam_yellow), liberadas pelo Palácio do Interruptor Amarelo.',
    ],
  },
  {
    uid: 'R1.16.MV.4',
    version: 'R1.16.MV.4',
    label: 'Correção · World',
    title: 'Movimentação Livre no Mapa e nas Fases Após Concluir Estágio no Modo World',
    isFix: true,
    items: [
      'Corrigido o erro que mantinha o gatilho de conclusão da fase ativo em loop no motor após retornar ao Overworld, impedindo o jogador de mover o personagem pelas estradas do mapa ou após vencer fases.',
      'Ao concluir qualquer estágio no Modo World, o estado do personagem e os controles são limpos de forma única e o loop de fase pausa enquanto o mapa está aberto.',
    ],
  },
  {
    uid: 'R1.16.SL.4',
    version: 'R1.16.SL.4',
    label: 'Correção · World',
    title: 'Correção do Softlock ao Salvar Progresso e Nova Opção Carregar Progresso (Modo World)',
    isFix: true,
    items: [
      'Corrigido o softlock que reabria infinitamente o modal de salvamento após salvar ou fechar o prompt de castelo concluído no Modo World.',
      'Adicionada a opção explícita "Carregar Progresso" no menu inicial, nas Configurações e na barra superior do Overworld para carregar diretamente qualquer um dos 3 slots salvos.',
    ],
  },
  {
    uid: 'R1.16.1B0.4',
    version: 'R1.16.1B0.4',
    label: 'Recurso · Editor',
    title: 'Campanha Personalizada em Sequência com Vários Mapas do Editor',
    isFix: true,
    items: [
      'Adicionado montador de Campanha Personalizada no Editor de Fases, permitindo selecionar, ordenar e reorganizar várias fases criadas ou importadas.',
      'Ao jogar a campanha personalizada, concluir cada fase avança automaticamente para a próxima fase criada na sequência até a tela de vitória final da campanha.',
    ],
  },
  {
    uid: 'R1.16.FH.4',
    version: 'R1.16.FH.4',
    label: 'Recurso · Editor',
    title: 'Atalhos Ctrl+Z e Ctrl+Y (Desfazer e Refazer) no Editor de Fases',
    isFix: true,
    items: [
      'Adicionado suporte completo a Ctrl+Z / Cmd+Z (Desfazer) e Ctrl+Y / Ctrl+Shift+Z (Refazer) no Editor de Fases, além de botões dedicados na barra de ferramentas.',
      'Pinceladas contínuas agrupam a edição inteira em um único passo reversível com histórico limitado para manter o uso de memória seguro.',
    ],
  },
  {
    uid: 'R02.16.PG.4',
    version: 'R02.16.PG.4',
    label: 'Correção · World',
    title: 'Animação de Entrada no Castelo Estilo Super Mario World',
    isFix: true,
    items: [
      'Adicionada sequência clássica de entrada no castelo ao concluir fases no modo Super Mario World: o personagem para diante do portal, adentra o arco do castelo com escala de profundidade, ergue a bandeira de vitória no topo e encerra com transição circular (iris-out) de volta ao mapa.',
    ],
  },
  {
    uid: 'R1.16.OV.4',
    version: 'R1.16.OV.4',
    label: 'Recurso · Fases',
    title: '4 Moedas Gigantes Flutuantes ("W") com Vida Extra por Fase',
    isFix: true,
    items: [
      'Adicionadas 4 Moedas Gigantes Flutuantes douradas com a letra "W" gravada distribuídas ao longo das fases jogáveis e indicador W:X/4 no HUD.',
      'Coletar todas as 4 moedas "W" dentro da mesma fase concede automaticamente +1 Vida Extra (1-UP) além de bônus de pontos.',
    ],
  },
  {
    uid: 'R1.16.SW.4',
    version: 'R1.16.SW.4',
    label: 'Correção · Combate',
    title: 'Inimigos Derrotados por Bola de Fogo Viram Moedas (Exceto Fantasmas e Esqueletos)',
    isFix: true,
    items: [
      'Inimigos comuns eliminados por bolas de fogo (como Goombas, Koopas, Paratroopas, Hammer Bros, Cheeps e Piranhas) agora se transformam diretamente em moedas coletáveis no local do impacto.',
      'Fantasmas (Boo) continuam imunes e Esqueletos (Dry Bones) mantêm o comportamento original sem virar moeda.',
    ],
  },
  {
    uid: 'R1.16.X6.4',
    version: 'R1.16.X6.4',
    label: 'Correção · World',
    title: 'Slots de Salvamento Manual Após Castelos & Fim do Salvamento Automático',
    isFix: true,
    items: [
      'Desativado completamente o salvamento automático no modo Super Mario World (partidas sempre iniciam limpas até o jogador carregar um slot salvo).',
      'Adicionados 3 Slots de Salvamento manuais exibidos automaticamente ao vencer castelos na Ilha WikiWorldWeb, com opção de salvar, carregar ou apagar cada slot pelo mapa.',
    ],
  },
  {
    uid: 'R1.16.13U.4',
    version: 'R1.16.13U.4',
    label: 'Recurso · Power-UPs',
    title: 'Carteira de Power-UPs (Reserva SMW) com Queda Automática ao Sofrer Dano',
    isFix: true,
    items: [
      'Adicionada a caixa "Carteira de Power-UPs" no topo do HUD estilo Super Mario World, armazenando power-ups extras ou substituídos (Cogumelo, Flor de Fogo, Folha, Pena ou Laço).',
      'Quando o jogador sofre dano e perde seu power-up atual, o item guardado na carteira cai automaticamente do alto da tela para ser pego e reequipado.',
    ],
  },
  {
    uid: 'R1.16.O0.4',
    version: 'R1.16.O0.4',
    label: 'Correção · World',
    title: 'Bloqueio de Reentrada no Palácio do Interruptor Amarelo Após Concluído',
    isFix: true,
    items: [
      'Impedido que o jogador entre ou jogue novamente o Palácio Interruptor Amarelo após já tê-lo concluído, mantendo a passagem pelas estradas do mapa intacta.',
    ],
  },
  {
    uid: 'R1.16.OY.4',
    version: 'R1.16.OY.4',
    label: 'Correção · Debug',
    title: 'Bloqueio e Desativação do Modo Debug ao Alcançar o Final da Fase',
    isFix: true,
    items: [
      'O Modo Debug e o cursor de posicionamento são desativados e bloqueados automaticamente caso o jogador alcance a zona final da fase (poste, castelo, machado do chefe, Switch Palace ou Bonus Stage), mesmo que já estivessem ativados.',
      'Impedida a reativação ou inserção de objetos via atalhos ou menu enquanto o personagem estiver no trecho final ou durante a conclusão da fase.',
    ],
  },
  {
    uid: 'R1.16.P4.4',
    version: 'R1.16.P4.4',
    label: 'Correção · Pontuação',
    title: 'Transformação de Inimigos Próximos ao Final da Fase em Pontos Multiplicados',
    isFix: true,
    items: [
      'Ao concluir a fase ou alcançar o objetivo final, inimigos comuns vivos próximos ao término da fase são convertidos automaticamente em pontos multiplicados (×2, ×3, ×4... até ×8).',
      'Projéteis inimigos remanescentes também são limpos na conclusão para garantir uma finalização limpa e recompensadora.',
    ],
  },
  {
    uid: 'R1.16.3FG.4',
    version: 'R1.16.3FG.4',
    label: 'Correção · Final & Bonus',
    title: 'Poste de Pontos (SMW), Carteira de Pontos & Bonus Stage de 9 Vidas',
    isFix: true,
    items: [
      'Substituído o poste de bandeira clássico pelo Poste de Pontos estilo Super Mario World (exceto nos castelos de chefe, que mantêm o machado original).',
      'Nova Carteira de Pontos (★ 00/100) exibida no HUD: atingir o topo do poste ou acumular 50 pontos concede +3 vidas (3-UP); ao atingir 100 pontos, a carteira zera e o jogador entra automaticamente no Bonus Stage.',
      'No Bonus Stage (3x3 blocos giratórios), cada bloco pode render até 1-UP (máximo de 9 vidas possíveis); quando todas as 9 possibilidades são finalizadas, a fase encerra e avança automaticamente.',
    ],
  },
  {
    uid: 'R1.16.1IZ.4',
    version: 'R1.16.1IZ.4',
    label: 'Correção · Editor',
    title: 'Tela Preta ao Testar Fase Editada & Limite Seguro de Entidades no Editor',
    isFix: true,
    items: [
      'Corrigida renderização em janela virtual (canvas limitado a 2048px de largura em memória) e reset completo de modo/efeitos ao testar fases editadas, eliminando telas pretas em fases largas ou após alternar com o Modo World.',
      'Aplicados limites seguros de entidades no Editor, na importação e no histórico de ações (máx. 60 inimigos, 120 moedas, 16 plataformas, 180 entidades no total e histórico limitado) para proteger a memória volátil do navegador.',
    ],
  },
  {
    uid: 'R1.16.116.4',
    version: 'R1.16.116.4',
    label: 'Correção · World',
    title: 'Correção das Fases Invertidas (Caverna e Água) no Modo Super Mario World',
    isFix: true,
    items: [
      'Corrigida a inversão de geração entre as fases W-2 (Caverna) e W-3 (Água) na Ilha WikiWorldWeb.',
      'W-2 agora carrega corretamente o tema subterrâneo de Caverna e W-3 carrega o tema aquático de Água.',
    ],
  },
  {
    uid: 'R1.16.HH.4',
    version: 'R1.16.HH.4',
    label: 'Correção · World',
    title: 'Remoção da Opção de Liberar Todas as Fases no Super Mario World',
    isFix: true,
    items: [
      'Removido o botão e a opção de liberar todas as fases diretamente no mapa do Super Mario World.',
      'A progressão pela Ilha WikiWorldWeb segue exclusivamente o desbloqueio sequencial ao concluir cada fase.',
    ],
  },
  {
    uid: 'R1.16.QO.4',
    version: 'R1.16.QO.4',
    label: 'Correção · Debug',
    title: 'Bloqueio de Inserção de Objetos no Modo Debug Próximo ao Final da Fase',
    isFix: true,
    items: [
      'Impedida a inserção de quaisquer objetos (moedas, power-ups, blocos ou inimigos) no Modo Debug em cima ou dentro de 3 blocos de distância do final da fase (bandeira, castelo, machado ou interruptor).',
      'Tentativas na zona protegida emitem alerta sonoro e aviso visual sem alterar blocos nem entidades do final.',
    ],
  },
  {
    uid: 'R1.16.EG.4',
    version: 'R1.16.EG.4',
    label: 'Correções · UID',
    title: 'Botão de Correções Recentes com Identificador UID por Entrada',
    isFix: true,
    items: [
      'Adicionado botão direto "Correções Recentes" na Tela Inicial, Menu de Pausa e barra inferior.',
      'Cada correção e atualização exibida no histórico agora traz sua etiqueta explícita UID: <identificador> e filtro rápido entre Correções Recentes e Todas as Atualizações.',
    ],
  },
  {
    uid: 'R1.16.UF.4',
    version: 'R1.16.UF.4',
    label: 'Correção · Menu',
    title: 'Bloqueio de Controles Interativos Durante o Menu Inicial e Overlays',
    isFix: true,
    items: [
      'Corrigido bug que permitia movimentar o personagem no menu usando os controles interativos na tela ou gamepad antes de iniciar a partida.',
      'Controles acoplados na tela só são exibidos e processados durante a partida ativa, e o loop do motor descarta comandos enquanto o jogo não foi iniciado.',
    ],
  },
  {
    uid: 'R1.16.7H.4',
    version: 'R1.16.7H.4',
    label: 'Interface · Menu',
    title: 'Simplificação da Tela Inicial',
    isFix: true,
    items: [
      'Tela Inicial reorganizada em hierarquia limpa: 3 modos principais em destaque (Clássico, Modo World Beta e Campanha 7 Mundos) e barra compacta de utilitários.',
      'Mantidos todos os recursos originais (Multiplayer, Editor, Ranking, Correções Recentes, Opções, Smart TV, Tela Cheia e classificação 16+) sem poluição visual.',
    ],
  },
  {
    uid: 'R1.16.UC.4',
    version: 'R1.16.UC.4',
    label: 'Correção · World',
    title: 'Retorno Livre para Fases Anteriores no Modo Super Mario World',
    isFix: true,
    items: [
      'Corrigida falha de navegação no mapa do Overworld que impedia voltar passo a passo pelas estradas até fases já concluídas.',
      'Movimentação por setas/D-Pad agora segue as conexões reais da estrada (incluindo retorno de W-5 até W-1 e do Palácio Amarelo), mantendo cliques e encadeamento contínuo de caminhada.',
    ],
  },
  {
    uid: 'RW0.15.0.PW.4',
    version: 'RW0.15.0.PW.4',
    label: 'World · Ilha 2',
    title: 'Segunda Ilha no Modo World (Preview Beta Indisponível)',
    isFix: true,
    items: [
      'Adicionada a Segunda Ilha (Ilha 2 · Terras de Chronus) acessível diretamente no mapa do Modo World.',
      'Na primeira fase (2-1) e no painel da ilha é exibido o aviso oficial: "(Versão Beta) ainda não disponível para jogar".',
    ],
  },
  {
    uid: 'RW0.15.0.1DM.4',
    version: 'RW0.15.0.1DM.4',
    label: 'World · Switch',
    title: 'Palácio do Interruptor Amarelo & Blocos [!] Amarelos (Ilha WikiWorldWeb)',
    isFix: true,
    items: [
      'Adicionada a fase Palácio Interruptor Amarelo conectada à Ilha WikiWorldWeb após W-1 (Overworld), com santuário próprio no mapa do Overworld.',
      'Pisar no Interruptor Amarelo gigante no final do Palácio ativa permanentemente todos os Blocos [!] Amarelos nas fases da ilha.',
      'Antes da ativação, os Blocos [!] aparecem como contornos pontilhados intangíveis; após ativar o interruptor, tornam-se blocos dourados sólidos que liberam Super Cogumelos ao serem atingidos.',
    ],
  },
  {
    uid: 'R0.15.0.6L.4',
    version: 'R0.15.0.6L.4',
    label: 'Smart TV',
    title: 'Adaptação de Jogabilidade para Controles Remotos de Smart TV',
    isFix: true,
    items: [
      'Novo Modo Smart TV (detecção automática em navegadores de TV ou ativação manual na Tela Inicial e em Configurações) com margem anti-corte (overscan) e destaque visual de foco.',
      'Suporte completo às teclas de controles remotos (Setas / 4·6·2·8, OK / Enter / Select / DPAD_CENTER, Voltar / Return Tizen e WebOS, Botões Coloridos Vermelho/Verde/Amarelo/Azul, Canal +/- e Play/Pause).',
      'Navegação espacial D-Pad pelos menus (Tela Inicial, Pausa, Fim de Jogo, Overworld e Modais) e opção de Pular com Seta ▲ ou Corrida Automática na TV para controles simples de 5 botões.',
    ],
  },
  {
    uid: 'R0.15.6J.3',
    version: 'R0.15.6J.3',
    label: 'Compatibilidade',
    title: 'Política de Preservação, Segurança Firebase & Suíte de Regressão',
    isFix: true,
    items: [
      'Estabelecida política formal de preservação garantindo integridade da física original, efeitos dos power-ups, sistema de pontuação/vidas e funcionalidades existentes.',
      'Autenticação Google e regras de segurança do Firebase preservadas e validadas contra o blueprint, incluindo documentação prévia de riscos de incompatibilidade.',
      'Adicionada suíte automatizada de testes de regressão cobrindo física, power-ups, pontuação, vidas, guarda de morte e compatibilidade multiplayer entre pares da mesma versão.',
    ],
  },
  {
    uid: 'R0.15.6J.2',
    version: 'R0.15.6J.2',
    label: 'Escalabilidade',
    title: 'Preparação Progressiva para Salas de 4 até 16 Jogadores',
    isFix: true,
    items: [
      'Capacidade de sala ampliada de 12 para até 16 jogadores simultâneos com bloqueio limpo quando a sala estiver lotada.',
      'Escala adaptativa por lotação: ajusta automaticamente a frequência efetiva (15 Hz até 4 jog. → 12 Hz até 8 → 10 Hz até 12 → 8 Hz até 16), deadband espacial e janela de agrupamento de eventos para conter operações quadráticas no Firebase.',
      'Otimização de renderização e memória para múltiplas entidades: cache de largura de crachás, descarte de partículas remotas fora de câmera, listas limitadas de IDs vistos e limpeza automática de eventos expirados.',
    ],
  },
  {
    uid: 'R0.15.6J.1',
    version: 'R0.15.6J.1',
    label: 'Multiplayer',
    title: 'Otimização da Sincronização Multiplayer & Redução de Operações',
    isFix: true,
    items: [
      'Frequência configurável de envio de posição entre 10 e 20 Hz (padrão 15 Hz), mantendo física, colisões e controles locais instantâneos a 60 FPS.',
      'Interpolação suave com predição assistida por velocidade para jogadores remotos, evitando saltos visuais entre pacotes de rede.',
      'Sincronização apenas por deltas (campos modificados) e supressão de atualizações redundantes quando parado, enviando apenas heartbeat mínimo quando ocioso.',
      'Agrupamento e deduplicação de eventos rápidos (moedas, blocos e inimigos) separados de transições críticas de fase e estado.',
      'Reconexão automática com backoff exponencial no Firebase/WebSocket e validação rigorosa de identidade e mensagens recebidas.',
    ],
  },
  {
    uid: 'R0.15.0.JM.4',
    version: 'R0.15.0.JM.4',
    label: 'Correção',
    title: 'Correção do HUD de Vidas & Alinhamento do Placar Externo',
    isFix: true,
    items: [
      'O HUD de vidas agora limita a exibição visual para até 5 corações com indicador compacto (+N) para vidas extras, evitando dezenas de ícones na barra.',
      'Corrigido o deslocamento vertical que empurrava o HUD externo para cima quando havia muitas vidas ou quebra de linha na barra superior.',
    ],
  },
  {
    uid: 'R0.15.0.RL.4',
    version: 'R0.15.0.RL.4',
    label: 'Correção',
    title: 'Bloqueio de Coleta e Colisões Após Morte do Personagem',
    isFix: true,
    items: [
      'Impedido que o personagem interaja com moedas, inimigos ou power-ups após entrar no estado de morte.',
      'Preservados placar, moedas e vidas existentes no momento da derrota.',
    ],
  },
  {
    uid: 'R0.15.0.OO.4',
    version: 'R0.15.0.OO.4',
    label: 'Correção',
    title: 'Correção de Jogabilidade · Easter Egg Restrito ao Modo Desenvolvedor',
    isFix: true,
    items: [
      'O Easter Egg "ILLEGAL INSTRUCTION" ao cair no abismo segurando corrida agora só é ativado quando o Modo Desenvolvedor estiver em uso.',
      'Em partidas normais sem o Modo Desenvolvedor, cair no abismo segurando corrida segue o comportamento padrão de perda de vida.',
    ],
  },
  {
    uid: 'SMB-REL-1.9',
    version: 'v1.9',
    label: 'Debug & Mapa',
    title: 'Modo Debug (Estilo Sonic) & Easter Egg "ILLEGAL INSTRUCTION"',
    items: [
      'Novo Modo Debug (estilo Sonic) ativável em Configurações ou na Página do Desenvolvedor: os pontos no placar viram coordenadas X/Y em tempo real.',
      'Cursor livre de inserção manual (tecla B / E): voe pela fase, alterne entre moedas, power-ups, blocos e inimigos (Shift / X / [ ]) e insira manualmente (Espaço / Z ou clique no mapa).',
      'Easter Egg do Modo Desenvolvedor: com o modo desenvolvedor ativo, cair no abismo segurando o botão de corrida aciona a tela bugada "ILLEGAL INSTRUCTION", que pode ser restaurada ao normal pressionando o Botão do Desenvolvedor.',
    ],
  },
  {
    uid: 'SMB-REL-1.8',
    version: 'v1.8',
    label: 'Beta V0.9',
    title: 'Super Mario World (Beta V0.9) · Overworld & Ilha WikiWorldWeb',
    items: [
      'Novo modo Super Mario World (Beta V0.9) com seleção interativa de fases diretamente no mapa do Overworld.',
      'História introdutória oficial de WazzimaGiygg enfrentando Chronus e Bowser para salvar a Princesa Femboy.',
      'Primeiro conjunto de mundos na Ilha WikiWorldWeb: Overworld, Caverna, Água, Mansão Fantasma e o Castelo de Johannnnes89.',
    ],
  },
  {
    uid: 'SMB-REL-1.7',
    version: 'v1.7',
    label: 'Campanha 7×5',
    title: 'Modo Singleplayer: 7 Mundos (35 Fases) & Princesa Femboy',
    items: [
      'Novo Modo Singleplayer acessível pelo Menu Inicial e Configurações com campanha completa de 7 Mundos e 5 fases em cada mundo (1-1 até 7-5).',
      'Fases variadas em sequência progressiva por superfície, cavernas subterrâneas, áreas aquáticas, mansões assombradas e castelos com Rei Koopa.',
      'Castelo Final (7-5): derrote o Rei Koopa final no último mundo para resgatar a Princesa Femboy em uma cena especial com diálogos, corações e tela de vitória da campanha.',
    ],
  },
  {
    uid: 'SMB-REL-1.6',
    version: 'v1.6',
    label: 'Mansão & Boos',
    title: 'Mansão de Fantasmas, Boos & Plataformas Flutuantes',
    items: [
      'Nova fase Mansão de Fantasmas (world-ghost) integrada à campanha entre o Mundo 2-2 e o Castelo 1-4, com janelas enluaradas, candelabros, névoa e música assombrada em tom menor.',
      'Fantasmas Boo: atravessam paredes perseguindo você apenas quando você vira de costas e congelam corando quando olhados de frente.',
      'Dry Bones: esqueletos que desmoronam ao serem pisados e se remontam após alguns segundos.',
      'Plataformas Flutuantes espectrais (horizontais, verticais e oscilantes) nos abismos da Mansão e disponíveis como pincéis no Editor de Fases.',
      'Proteção contra atalho pelo teto: pular alto demais acima do teto na Caverna ou Mansão faz o jogador perder uma vida e morrer (exceto com o modo de desenvolvedor ativado).',
    ],
  },
  {
    uid: 'SMB-REL-1.5',
    version: 'v1.5',
    label: 'Editor & Arquivos',
    title: 'Editor de Fases Avançado, Exportação & Imortalidade',
    items: [
      'Criação e edição de fases na memória temporária do navegador com blocos, canos, moedas, plataformas móveis e inimigos.',
      'Exportação e upload de fases em arquivo (.smb.json) para salvar backups ou carregar mapas criados.',
      'Botão direto para voltar ao Menu Inicial, modo Imortal ON/OFF exclusivo para testes no editor e alerta caso a fase não tenha Poste ou Machado final.',
      'Proteção de recordes: partidas em fases do Editor não registram pontuação no Ranking local.',
    ],
  },
  {
    uid: 'SMB-REL-1.4',
    version: 'v1.4',
    label: 'Inimigos & Castelo',
    title: 'Paratroopas, Hammer Brothers & Castelo Clássico',
    items: [
      'Koopa Paratroopas alados com trajetória em arco saltitante.',
      'Hammer Brothers que saltam entre alturas e arremessam martelos contra o jogador.',
      'Cutscene clássica do Toodle ao concluir o Castelo 1-4.',
      'Mecânica clássica de Vida Infinita ao quicar consecutivamente em cascos e inimigos.',
    ],
  },
  {
    uid: 'SMB-REL-1.3',
    version: 'v1.3',
    label: 'Recursos & Cheats',
    title: 'Câmera Suave, Power-Ups, Aviso 16+ & Cheats',
    items: [
      'Câmera suave com interpolação, novos power-ups (Folha, Pena e Laço especial) e modo Sem Fim cíclico.',
      'Aviso de classificação recomendada para maiores de 16 anos e créditos de projeto não oficial de fãs na tela inicial.',
      'Menu de desenvolvedor com opção de teleporte direto para o final da fase.',
    ],
  },
];

export const UpdatesModal: React.FC<UpdatesModalProps> = ({
  isOpen,
  initialFilter = 'all',
  onClose,
}) => {
  const [filter, setFilter] = useState<UpdatesModalFilter>(initialFilter);

  useEffect(() => {
    if (isOpen) {
      setFilter(initialFilter);
    }
  }, [isOpen, initialFilter]);

  const visibleEntries = useMemo(() => {
    if (filter === 'fixes') {
      return GAME_UPDATES.filter(entry => entry.isFix);
    }
    return GAME_UPDATES;
  }, [filter]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="updates-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div className="relative w-full max-w-2xl bg-stone-900 border-2 border-purple-500/60 rounded-xl shadow-2xl p-5 sm:p-6 text-stone-100 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-stone-800">
          <div className="flex items-center gap-3">
            {filter === 'fixes' ? (
              <Wrench className="w-6 h-6 text-amber-400 shrink-0" />
            ) : (
              <ScrollText className="w-6 h-6 text-purple-400 shrink-0" />
            )}
            <div>
              <h2
                id="updates-modal-title"
                className="text-sm sm:text-base font-['Press_Start_2P',monospace] text-amber-400"
              >
                {filter === 'fixes' ? 'CORREÇÕES RECENTES' : 'NOVIDADES DO JOGO'}
              </h2>
              <p className="text-[11px] sm:text-xs text-stone-400 mt-1">
                {filter === 'fixes'
                  ? 'Registro de correções com identificador UID exclusivo'
                  : 'Atualizações e correções recentes adicionadas ao projeto'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar novidades"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-stone-800 text-stone-400 hover:text-white transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Tabs (R1.16.EG.4) */}
        <div className="flex flex-wrap items-center gap-2 pt-3">
          <button
            type="button"
            onClick={() => setFilter('fixes')}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
              filter === 'fixes'
                ? 'bg-amber-950/80 border-amber-400 text-amber-200'
                : 'bg-stone-950/70 border-stone-700 text-stone-400 hover:text-stone-200'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Correções Recentes ({GAME_UPDATES.filter(u => u.isFix).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
              filter === 'all'
                ? 'bg-purple-950/80 border-purple-400 text-purple-200'
                : 'bg-stone-950/70 border-stone-700 text-stone-400 hover:text-stone-200'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span>Todas as Atualizações ({GAME_UPDATES.length})</span>
          </button>
        </div>

        {/* Super Mario TypeScript Update ID Spec Strip */}
        <div className="mt-3 rounded-lg bg-stone-950/75 border border-purple-500/35 px-3 py-2 text-[11px] font-mono text-stone-300 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="text-purple-300">Padrão {SMT_UPDATE_ID_SPEC.name}:</strong>{' '}
            {SMT_UPDATE_ID_SPEC.pattern}
          </span>
          <span className="text-amber-300 font-semibold">
            Atual: {SMT_CURRENT_UPDATE_ID}
          </span>
        </div>

        {/* Changelog entries */}
        <div className="space-y-4 pt-4">
          {visibleEntries.map((entry, idx) => {
            const smtMeta = parseSmtUpdateId(entry.uid) ?? parseCentralReportUpdateId(entry.uid);
            return (
              <section
                key={entry.uid}
                className={`rounded-lg border p-4 ${
                  idx === 0
                    ? 'bg-purple-950/30 border-purple-500/50'
                    : 'bg-stone-950/60 border-stone-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-stone-400">
                    <span className={idx === 0 ? 'text-purple-300 font-bold' : 'text-amber-300 font-bold'}>
                      {entry.version}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={idx === 0 ? 'text-amber-300 font-semibold' : 'text-stone-400'}>
                      {entry.label}
                    </span>
                  </div>
                  <span
                    title={
                      smtMeta
                        ? `Versão ${smtMeta.version} (Dia ${smtMeta.day}/Mês ${smtMeta.month}) · Frase: ${smtMeta.phrase} · Registro: ${smtMeta.formattedTime}`
                        : undefined
                    }
                    className="px-2 py-0.5 rounded bg-stone-900 border border-stone-700 text-[10px] font-mono text-emerald-300 select-all"
                  >
                    UID: {entry.uid}
                  </span>
                </div>

                {smtMeta && (
                  <p className="text-[10px] sm:text-[11px] font-mono text-purple-200/90 mb-2">
                    Versão {smtMeta.version} · Dia {smtMeta.day} (0x{smtMeta.dayHex}) / Mês {smtMeta.month} (0x{smtMeta.monthHex}) · Código: {smtMeta.phrase} · Registro: {entry.registeredAt ?? smtMeta.formattedTime}
                    {entry.statusLabel ? ` · ${entry.statusLabel}` : ''}
                  </p>
                )}

                <h3 className="text-sm sm:text-base font-bold text-white mb-2.5 leading-snug">
                  {entry.title}
                </h3>

                <ul className="space-y-1.5 text-xs sm:text-sm text-stone-300 leading-relaxed list-disc pl-5">
                  {entry.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        {/* Footer */}
        <div className="pt-5 mt-5 border-t border-stone-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-lg bg-stone-700 hover:bg-stone-600 text-white font-medium text-xs sm:text-sm transition cursor-pointer whitespace-nowrap shrink-0"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
