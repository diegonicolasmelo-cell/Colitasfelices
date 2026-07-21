/**
 * Punto de entrada de la web app.
 */

function doGet() {
  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setTitle('Life OS')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Permite <?!= include('archivo') ?> en las plantillas HTML. */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}
