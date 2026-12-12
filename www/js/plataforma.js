/*
 * plataforma.js — o que muda entre o app Android (Capacitor) e o navegador:
 * salvar/compartilhar o backup e o botão "voltar" do Android.
 */
(function () {
  'use strict';
  const Cap = window.Capacitor;
  const nativo = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const P = (Cap && Cap.Plugins) || {};

  /** Entrega o arquivo de backup: no Android abre o "Compartilhar" (Drive, WhatsApp, Arquivos...); no navegador baixa. */
  async function entregarArquivo(nome, texto) {
    if (nativo && P.Filesystem && P.Share) {
      const r = await P.Filesystem.writeFile({ path: nome, data: texto, directory: 'CACHE', encoding: 'utf8' });
      try {
        await P.Share.share({ title: 'Backup do Sobrecarga', text: 'Backup do Sobrecarga', files: [r.uri], dialogTitle: 'Salvar backup em...' });
      } catch (e) {
        const msg = String((e && e.message) || e);
        if (/cancel/i.test(msg)) return 'cancelado';
        await P.Share.share({ title: 'Backup do Sobrecarga', url: r.uri, dialogTitle: 'Salvar backup em...' });
      }
      return 'ok';
    }
    const blob = new Blob([texto], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return 'ok';
  }

  /** Botão "voltar" do Android: a função recebe e devolve true se tratou (senão o app fecha). */
  function aoVoltar(fn) {
    if (!(nativo && P.App)) return;
    P.App.addListener('backButton', () => {
      if (!fn()) P.App.exitApp();
    });
  }

  window.SobrePlataforma = { nativo, entregarArquivo, aoVoltar };
})();
