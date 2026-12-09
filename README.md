# Mega Escala

Sistema inteligente de gerenciamento de escalas de voluntários da Mega Church.

**Crédito:** Desenvolvido por Walmen Teodoro.

## Objetivo

Organizar eventos e escalas de voluntários de mídia/áudio e vídeo, respeitando qualificações, disponibilidade, preferências, limites e regras de distribuição justa.

## Perfis

- **Líder:** administra cadastros, funções, eventos, regras, geração/publicação de escalas, confirmações, substituições, notificações e identidade visual.
- **Servo do Senhor:** mantém seu perfil, informa disponibilidade e impedimentos, consulta escalas, confirma presença e solicita trocas/substituições.

## Funções iniciais

- Câmera 1 (prioritária)
- Câmera 3 (complementar)
- Transmissão / Torre

As funções e quantidades por evento deverão ser configuráveis pela liderança.

## Regras fundamentais

- Restrições obrigatórias nunca podem ser violadas pelo algoritmo.
- Preferências são consideradas na otimização, mas podem ser flexibilizadas com justificativa.
- A escala é otimizada considerando o período inteiro e o histórico, buscando distribuição equilibrada.
- Vagas sem voluntários elegíveis devem permanecer abertas e ser sinalizadas; o sistema não inventa disponibilidade.
- Toda escala publicada exige confirmação individual.
- Substituições e trocas passam por validação de elegibilidade e conflitos e mantêm histórico de auditoria.
- Notificações são direcionadas somente às pessoas envolvidas.

## Tecnologia planejada

- React + TypeScript + Vite
- PWA responsivo para Android, iOS e computadores
- Supabase para autenticação, banco de dados, arquivos e recursos em tempo real
- Algoritmo próprio para geração e validação das escalas

## Segurança e ambientes

O projeto terá Supabase independente do WITAFARMA. Desenvolvimento e produção deverão usar projetos separados. Segredos e chaves privadas nunca devem ser enviados ao GitHub; usar variáveis de ambiente e políticas RLS no Supabase.

## Estado do projeto

Repositório inicializado. A implementação será feita em etapas, começando pela base do PWA, autenticação e perfis, antes dos módulos de disponibilidade e geração de escalas.
