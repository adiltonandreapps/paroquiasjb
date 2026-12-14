# Subdomínio app.paroquiasjb.org.br (Hostinger)

Conteúdo da pasta `app/` → enviar para a pasta do subdomínio na Hostinger
(normalmente `public_html/app` ou `domains/paroquiasjb.org.br/public_html/app`).

| Arquivo | Para quê |
|---|---|
| index.html | Abre o app (Google Apps Script) em tela cheia com o endereço app.paroquiasjb.org.br |
| .htaccess | Força HTTPS e faz app.paroquiasjb.org.br/manual abrir o manual |
| manifest.webmanifest, icon-*.png, apple-touch-icon.png | Ícone e nome ao "Adicionar à tela inicial" |

Se criar uma nova implantação no Apps Script (endereço /exec diferente), troque `APP_URL` no `index.html`.
Para usar a logo real como ícone, substitua os PNGs mantendo os mesmos nomes e tamanhos (192, 512 e 180 px).

Desenvolvido por Adilton Andre.
