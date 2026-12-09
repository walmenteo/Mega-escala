# Preparação do acesso inicial — Mega Escala

A migração 0001 já foi executada. Para ativar o novo fluxo de usuários, faça os passos abaixo na ordem.

## 1. Executar a segunda migração

No projeto Supabase correto, abra SQL Editor → New query e execute o conteúdo completo de:

supabase/migrations/0002_secure_accounts.sql

## 2. Configurar os Secrets da Edge Function

No painel do Supabase, abra Edge Functions → Secrets e cadastre:

- SUPABASE_URL — URL deste projeto.
- SUPABASE_SERVICE_ROLE_KEY — chave secreta de serviço, somente no servidor.
- BOOTSTRAP_SECRET — segredo aleatório forte, criado por você, usado uma única vez para autorizar o provisionamento.
- BOOTSTRAP_ADMIN_PASSWORD — senha temporária combinada para o primeiro administrador.
- TEMPORARY_USER_PASSWORD — senha temporária usada nos novos cadastros e redefinições.

**Nunca coloque SUPABASE_SERVICE_ROLE_KEY, BOOTSTRAP_SECRET ou senhas no frontend, GitHub, mensagens ou arquivos públicos.** Esses valores devem existir apenas nos Secrets da função.

## 3. Publicar a Edge Function

Publique a função account-admin usando o código em:

supabase/functions/account-admin/index.ts

O arquivo supabase/config.toml configura a função para validar a sessão dentro do próprio código. Não remova essa validação manual.

## 4. Primeiro acesso

1. Abra o Mega Escala.
2. Clique em Primeiro acesso administrativo.
3. Informe o BOOTSTRAP_SECRET cadastrado nos Secrets.
4. O sistema cria o usuário admin.
5. Entre com a senha temporária definida em BOOTSTRAP_ADMIN_PASSWORD.
6. O sistema obriga a criar uma senha pessoal.
7. Cadastre o primeiro Líder da igreja.
8. Depois que o cadastro estiver correto, use Finalizar provisionamento. A conta técnica inicial será desativada.

## 5. Senhas de usuários

As contas criadas pelo Líder usam TEMPORARY_USER_PASSWORD. No primeiro login, cada pessoa precisa cadastrar uma senha própria. Ao redefinir uma senha, a mesma senha temporária volta a valer e a troca é exigida novamente.

## Observações

- O login é pelo nome de usuário, não por e-mail real. O backend cria um identificador interno de autenticação.
- Como não há e-mail real associado, a recuperação é feita pelo Líder dentro do sistema.
- A senha temporária compartilhada é um compromisso operacional; deve ser trocada no primeiro acesso e não deve ser reutilizada como senha pessoal.
- Esta etapa ainda precisa ser publicada no Supabase e validada em ambiente real antes de liberar o acesso à igreja.