# Como executar o Mega Escala no Windows

## Pré-requisitos
- Node.js 20 ou superior (recomendado Node.js 22 LTS).
- Git instalado.
- Acesso ao projeto Supabase exclusivo do Mega Escala.

## 1. Baixar o projeto
Abra o PowerShell e execute:

```powershell
cd $HOME\Desktop
git clone https://github.com/walmenteo/Mega-escala.git
cd Mega-escala
```

Se a pasta já existir, entre nela com:
```powershell
cd $HOME\Desktop\Mega-escala
git pull
```

## 2. Configurar o Supabase no ambiente local
Crie o arquivo local sem enviá-lo ao GitHub:

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

Preencha somente:
- `VITE_SUPABASE_URL`: URL do projeto Mega Escala.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: chave publicável do projeto Mega Escala.

Não coloque `service_role`, `BOOTSTRAP_SECRET` ou qualquer segredo administrativo neste arquivo. Os três Secrets administrativos ficam somente no Supabase Edge Functions.

## 3. Instalar e iniciar
```powershell
npm install
npm run dev -- --host 0.0.0.0
```

O Vite mostrará um endereço local, normalmente `http://localhost:5173`. Abra-o no Chrome do próprio computador.

Para interromper o servidor, volte ao PowerShell e pressione `Ctrl + C`.

## 4. Gerar build de produção
```powershell
npm run build
```

Os arquivos finais serão gerados na pasta `dist`.

## Estado atual
A base visual, autenticação por usuário/senha, troca obrigatória de senha e administração inicial de contas estão implementadas no código. As telas de escala, eventos, disponibilidade, solicitações, notificações e perfil ainda precisam ser conectadas às operações reais antes de considerar o software pronto para uso pela igreja.

A Edge Function `account-admin` deve estar publicada no Supabase com Verify JWT desativado e os Secrets configurados. A migração `0001` e a migração `0002` devem estar aplicadas no projeto Mega Escala.
