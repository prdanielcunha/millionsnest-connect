# Catálogo Lumévia — autoridade do Hub

Produção consulta https://www.millionsnest.com/api/v1/public/commercial/catalogs/lumevia em dúvidas comerciais e menus. O catálogo versionado local e o antigo store Firestore permanecem apenas como fixtures/compatibilidade de testes; não são usados como fallback em produção. Falhas encaminham à equipe sem cotar preços antigos. Menus dinâmicos têm revisão e paginação, para evitar interpretar numeração antiga como outro produto. A verificação de release compara a versão do Hub e a versão verificada pelo Connect. Não alterar pedidos já aceitos.
