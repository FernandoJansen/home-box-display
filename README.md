# Home Box Display

Site estático (HTML, CSS e JavaScript puro, sem build) para exibir os treinos no tablet (a TV só espelha a tela dele), cadastrados pelo computador.

| Página | Onde abrir | Para quê |
|---|---|---|
| `admin.html` | Computador | Cadastrar seg/qua/sex, salvar rascunho, publicar a semana |
| `tv.html?tablet=1` | Tablet | Escolher o dia e passar as etapas (setas ou deslizando o dedo) |
| `index.html` | Qualquer | Atalhos para as duas telas acima |

O modo antigo, com a TV abrindo `tv.html` e o tablet pareado por código em `controle.html`, continua disponível, mas sem atalho na página inicial.

## Testar no computador (modo local, sem Supabase)

Descompacte a pasta e abra os arquivos com dois cliques, de preferência no **Chrome ou Edge**, em abas do **mesmo navegador**:

1. `admin.html`: preencha, salve e publique.
2. `tv.html`: anote o código de 4 dígitos.
3. `controle.html`: digite o código e navegue.

Não abra direto de dentro do .zip: o Windows abre uma cópia temporária e os arquivos de `js/` e `css/` não são encontrados.

No modo local os dados ficam no `localStorage` e a comunicação TV/tablet usa `BroadcastChannel`, que só funciona entre abas do mesmo navegador. Para aparelhos diferentes, configure o Supabase.

Se algum navegador não salvar os dados abrindo por arquivo, sirva a pasta com `python -m http.server 8000` e use `http://localhost:8000/admin.html`.

## Como funciona

- **Rascunho e publicada**: o banco guarda no máximo duas versões. A administração edita o rascunho; "Publicar nova semana" copia o rascunho para a publicada (substitui a anterior, sem histórico). Assim dá para preparar a semana seguinte enquanto a atual continua no ar.
- **Pareamento**: a TV gera um código de 4 dígitos (fica salvo nela). O tablet entra no canal com esse código e envia o estado (`dia`, `etapa` e o conteúdo do dia). A TV não consulta o banco: só mostra o que o tablet manda. Se a TV recarregar, ela pede o estado de novo e o tablet reenvia.
- **Ajuste de texto na TV**: o tamanho da letra é calculado para o conteúdo caber na tela. Linhas que começam com número (`10 Air Squats`) ficam com o número em destaque.
- **Prévia**: o botão "Pré-visualizar" na administração abre a tela da TV com o rascunho (setas ← → navegam).
- Na TV, um clique ativa tela cheia e pede para a tela não apagar (Wake Lock, onde o navegador suporta). As setas do teclado também avançam e voltam.

## Configurar o Supabase

1. Crie um projeto em supabase.com.
2. Em **SQL Editor**, cole e rode `supabase/schema.sql`.
3. Em **Authentication > Sign In / Providers**, desative "Allow new users to sign up" e, em **Authentication > Users**, crie seu usuário com e-mail e senha.
4. No SQL Editor, autorize esse usuário como administrador:
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'SEU_EMAIL';
   ```
5. Em **Project Settings > API**, copie a *Project URL* e a *anon / publishable key* para `js/config.js`.

Segurança: a chave anon é pública (vai para o navegador de qualquer jeito). Quem protege os dados são as políticas RLS: qualquer pessoa lê só a semana publicada; ler o rascunho, salvar e publicar exige login de um usuário da tabela `admins`. Nunca coloque a `service_role` key no site.

O canal TV/tablet usa Realtime Broadcast em canal público. Quem souber o código pode trocar a etapa exibida na TV; para um home box o risco é baixo. Para trocar o código, apague `hbd:codigo-tv` do armazenamento do navegador da TV.

## Publicar no GitHub Pages

1. Crie um repositório e envie o conteúdo desta pasta (com `index.html` na raiz).
2. Em **Settings > Pages**, escolha *Deploy from a branch*, branch `main`, pasta `/ (root)`.
3. O site fica em `https://SEU_USUARIO.github.io/NOME_DO_REPO/`.

## Personalizar

- **Fotos dos atletas**: coloque os arquivos em `assets/atletas/` e ajuste `CONFIG.fotos` em `js/config.js` (uma foto por lado em cada etapa, `null` para nenhuma). As fotos mantêm a proporção, são apoiadas na base da tela, limitadas a 36% da largura e recebem sombra e degradê para o centro. Use JPG com no máximo ~1600px de altura para carregar rápido.
- **Nome**: `CONFIG.nomeBox`.
- **Cores e fontes**: variáveis no início de `css/base.css`.

## Estrutura

```
index.html  admin.html  controle.html  tv.html
css/        base.css (tokens), admin.css, controle.css, tv.css
js/
  config.js   única configuração editável
  modelo.js   dias, etapas e formato dos dados
  store.js    camada de dados: modo local e modo Supabase, mesma interface
  admin.js  controle.js  tv.js  ui.js
supabase/schema.sql
assets/atletas/   fotos 
```
