package com.controledonativos.app;

import android.app.DownloadManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (getBridge() == null) {
            return;
        }

        WebView webView = getBridge().getWebView();
        if (webView == null) {
            return;
        }

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(
                String url,
                String userAgent,
                String contentDisposition,
                String mimetype,
                long contentLength
            ) {
                if (url == null || url.trim().isEmpty()) {
                    return;
                }

                Uri uri = Uri.parse(url.trim());
                String scheme = uri.getScheme();
                if (scheme == null || !"https".equalsIgnoreCase(scheme)) {
                    Toast.makeText(
                        MainActivity.this,
                        "Link de download inválido.",
                        Toast.LENGTH_SHORT
                    ).show();
                    return;
                }

                String fileName = URLUtil.guessFileName(url, contentDisposition, mimetype);
                if (fileName == null || fileName.trim().isEmpty()) {
                    fileName = "controle-de-donativos.apk";
                }
                // Evita caracteres de caminho no nome do arquivo
                fileName = fileName.replaceAll("[/\\\\]+", "_");

                try {
                    DownloadManager.Request request = new DownloadManager.Request(uri);
                    request.setMimeType(mimetype);
                    request.addRequestHeader("User-Agent", userAgent);
                    request.setTitle(fileName);
                    request.setDescription("Baixando atualização do Controle de Donativos...");
                    request.setNotificationVisibility(
                        DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
                    );
                    request.setDestinationInExternalPublicDir(
                        Environment.DIRECTORY_DOWNLOADS,
                        fileName
                    );

                    DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(request);
                        Toast.makeText(
                            MainActivity.this,
                            "Download iniciado. Confira a barra de notificações.",
                            Toast.LENGTH_LONG
                        ).show();
                        return;
                    }
                } catch (Exception ignored) {
                    // Fallback para abrir no navegador externo
                }

                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception e) {
                    Toast.makeText(
                        MainActivity.this,
                        "Não foi possível iniciar o download. Use 'Copiar link'.",
                        Toast.LENGTH_LONG
                    ).show();
                }
            }
        });
    }
}
