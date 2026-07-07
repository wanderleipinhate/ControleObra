# Perficon Obras

Sistema web da Perficon para acompanhar obras, prazos, fotos, equipes e usuários.

## O que está pronto

- Login com perfis `admin` e `operador`
- Cadastro, edição e exclusão de obras
- Registro de atualizações com fotos
- Exclusão de usuário sem perder o histórico das obras e atualizações
- Redefinição de senha pela área administrativa
- Dashboard com indicadores, prazos e últimas movimentações
- Persistência local em `data/db.json`
- Estrutura PWA com manifesto, service worker e ícones PNG
- Docker pronto para publicação

## Acessos atuais

- Administrador: `admin` / `admin123`
- Operador: `operador` / `obra123`

Altere essas senhas assim que começar a usar.

## Como rodar localmente

```bash
npm install
npm run dev
```

Frontend:

- `http://localhost:5173`
- `http://IP-DO-SEU-PC:5173` para abrir no celular na mesma rede

## Como gerar a versão final

```bash
npm run build
npm run start
```

App completo:

- `http://localhost:3001`
- `http://IP-DO-SEU-PC:3001`

## Sobre a instalação no celular

Se você abrir pelo endereço local `http://192.168.x.x:5173`, o navegador pode criar apenas um atalho e não instalar o app completo.

Motivo:

- O navegador costuma exigir HTTPS para considerar a instalação completa
- Em rede local por HTTP, normalmente o resultado e somente atalho

Depois da publicação com HTTPS, a instalação como aplicativo passa a funcionar corretamente.

## Publicação gratuita para teste

### Melhor caminho atual

Para teste gratuito com HTTPS, o caminho mais simples neste projeto é usar Railway com Docker.

O projeto já está preparado para isso:

- `Dockerfile` pronto
- `DATA_DIR=/data` no container
- Pasta persistente esperada em `/data`

### Passo a passo no Railway

1. Suba este projeto para um repositório GitHub.
2. Crie conta em Railway.
3. Clique em `New Project`.
4. Escolha `Deploy from GitHub Repo`.
5. Selecione este repositório.
6. O Railway vai detectar o `Dockerfile` automaticamente.
7. No serviço criado, abra `Variables` e confirme:
   - `PORT=3001`
   - `HOST=0.0.0.0`
   - `DATA_DIR=/data`
8. Em `Volumes`, crie um volume e monte em `/data`.
9. Em `Networking`, clique em `Generate Domain`.
10. Acesse a URL `https://...railway.app`.

Depois disso:

- use o domínio HTTPS no celular
- abra o menu do navegador
- escolha `Instalar app` ou `Adicionar a tela inicial`

## Docker local

```bash
docker build -t perficon-obras .
docker run -p 3001:3001 -v %cd%/data:/data perficon-obras
```

No Linux/macOS, troque `%cd%/data` pelo caminho equivalente.

## Estrutura principal

- `src/`: interface React
- `server/`: API Express e regras de negócio
- `data/`: banco local em JSON
- `public/`: manifesto, ícones e arquivos PWA
- `Dockerfile`: publicação em container

## Observações

- O arquivo `data/db.json` é criado automaticamente no primeiro uso.
- As fotos são reduzidas antes do envio para caber melhor no armazenamento.
- Para crescer em produção, o caminho recomendado é migrar o banco local para PostgreSQL e as imagens para armazenamento dedicado.
