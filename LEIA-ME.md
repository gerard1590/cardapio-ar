# Cardápio em realidade aumentada

Site estático: não precisa de servidor próprio, banco de dados nem mensalidade.

## Ver no computador

```powershell
python -m http.server 8123 --bind 127.0.0.1 --directory "$HOME\Documents\cardapio-ar"
```

Abra http://localhost:8123. A câmera só funciona no celular, com o site publicado em um endereço `https://`.

## Antes de publicar

1. Preencha `config.js` (empresa, WhatsApp, encarregado de dados, hospedagem) e ponha `demonstracao: false`.
2. Troque pratos, preços e alergênicos pelos reais.
3. Peça a um advogado para revisar `legal.html`.
4. Apague a linha `noindex` de `index.html`.
5. Rode `python ferramentas/verificar.py --publicar`. Ele falha se faltar algum dado.

O QR Code de cada mesa é o endereço do site com `?mesa=12` no fim.

## Trocar um prato por um escaneado

Coloque `modelos/ID.glb` (Android), `modelos/ID.usdz` (iPhone) e `modelos/ID.webp` (imagem quadrada que mostra 22 cm de largura), e escreva em `medidas.js` a medida tirada com régua. O verificador acusa se o `.glb` não bater com ela.

Os pratos atuais vêm de `ferramentas/criar_pratos.py`, que roda no Blender.

## Os 19 itens

| Item | Onde está |
|---|---|
| 1. Política de privacidade | `legal.html#privacidade` |
| 2. Termos de uso | `legal.html#termos` |
| 3. Política de cookies | `legal.html#cookies` |
| 4. Aviso de cookies | barra no rodapé da primeira visita |
| 5. Política de reembolso | `legal.html#reembolso` |
| 6. Consentimento nos formulários | caixa desmarcada no pedido |
| 7. Só os dados necessários | só primeiro nome e mesa |
| 8. Rastreamento de analytics | nenhum |
| 9. Embeds de terceiros | nenhum; a regra CSP do `index.html` bloqueia |
| 10. Site acessível | HTML semântico, foco visível, `legal.html#acessibilidade` |
| 11. Texto alternativo | campo `alt` de cada prato em `config.js` |
| 12. Contraste de cor | conferido por `verificar.py` |
| 13. Formulário pelo teclado | campos nativos, erro leva o foco ao campo |
| 14. Botões claros | cada botão diz o que faz |
| 15. Sem avaliação falsa | nenhuma avaliação no site |
| 16. Dados da empresa | rodapé, vindos de `config.js` (**falta preencher**) |
| 17. Direito das imagens | pratos originais, `legal.html#creditos` |
| 18. Leis locais | textos com base nas leis do Brasil; **falta conferir as da sua cidade e estado**, como a exigência de cardápio impresso |
| 19. Outros riscos legais | alergênicos, variação de tamanho, uso da câmera, demonstração marcada |
