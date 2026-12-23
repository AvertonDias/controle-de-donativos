# Push com App Fechado e APK Android — Controle de Donativos

Guia rápido para ativar notificações em segundo plano no **PWA** e gerar, assinar e atualizar o **APK Android (Capacitor 8)** via GitHub Actions.

---

## 1. PWA / Web

### Variáveis na Vercel (somente nomes)
Confirme que estão configuradas em **Produção**:
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (chave pública do certificado Web Push em **Firebase Console → Configurações do projeto → Cloud Messaging → Certificados push da Web**)
- `ID_DO_PROJETO_FIREBASE` (ou `FIREBASE_PROJECT_ID`)
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`
- `CRON_SECRET`
- `NEXT_PUBLIC_API_BASE_URL`

### Ativação no aparelho
1. Abra o app em **HTTPS** (ou instalado como PWA).
2. Clique em **Ativar** no banner de notificações (ou em **Configurações → Testar Notificação Push**).
3. Aceite a permissão do navegador.
4. No Firestore, confira se foi criado um documento com `platform: "web"` em `users/{seuUid}/fcmTokens`.

### Cron automático de lembretes
- Agendado em `vercel.json` na rota `/api/cron/receipt-reminders` com `0 14 * * *` (**11:00 BRT**, fuso `America/Sao_Paulo`, 1x por dia — compatível com o plano Vercel Hobby).
- Lembretes de reuniões sem lançamento disparam uma única vez por data (deduplicados em `users/{uid}/sentReminders/{data}`).

---

## 2. APK Android (Capacitor 8 + GitHub Actions)

### Passo 1 — Firebase Console e `google-services.json`
1. Em **Firebase Console** (projeto `studio-4569746097-699d7`) → **Configurações do projeto → Seus apps → Adicionar app Android**, cadastre o pacote:
   ```
   com.controledonativos.app
   ```
2. Baixe o arquivo **`google-services.json`** real.
3. Salve exatamente em:
   ```
   android/app/google-services.json
   ```
   *(O workflow falha de propósito se este arquivo não existir ou não contiver `com.controledonativos.app`.)*

### Passo 2 — Gerar APK e cadastrar SHA-1 (Login Google + Push)
O workflow `.github/workflows/android-apk.yml`:
- Usa assinatura fixa (`~/.android/debug.keystore` em cache com chave `android-debug-keystore-v1`).
- Executa `npm run cap:build` (gera o export estático `out/` e roda `cap sync android`).
- Compila com `./gradlew assembleDebug` e valida a assinatura via `apksigner verify --print-certs`.
- Renomeia o APK para `controle-de-donativos-v<VERSION>.apk` lendo `versionName` em `android/app/build.gradle`.
- Publica/atualiza a Release `v<VERSION>` no repositório `AvertonDias/controle-de-donativos` mantendo as releases anteriores.

Após o **1º run** no GitHub Actions:
1. Copie o **SHA-1** (e opcionalmente o **SHA-256**) impresso no log do step *"Gerar/validar keystore e conferir SHA-1 / SHA-256"*.
2. Cadastre esse **SHA-1** no Firebase Console (**Configurações do projeto → Seus apps → Android `com.controledonativos.app` → Adicionar impressão digital**).
3. Baixe novamente o `google-services.json` atualizado (necessário para o login nativo com Google) e substitua `android/app/google-services.json`.
4. Preencha `EXPECTED_SHA1` em `.github/workflows/android-apk.yml` para travar a assinatura nos próximos builds.

### Passo 3 — Como lançar nova versão do APK
1. Atualize `versionCode` (+1) e `versionName` (ex.: `"1.0.1"`) em `android/app/build.gradle`.
2. Faça push na `main` (ou crie a tag `v1.0.1` / dispare o workflow manualmente em **Actions → Build Android APK**).
3. O banner interno do APK (exibido **somente** no app nativo, nunca na Web/PWA) consulta automaticamente a última release em `AvertonDias/controle-de-donativos`, compara com a versão instalada e exibe **Baixar atualização** (com fallback **Copiar link**).

### Build local opcional
```bash
npm run cap:build
npm run cap:open
```
Ao abrir no Android 13+, toque em **Ativar** no banner (ou em **Configurações**) e aceite a permissão **POST_NOTIFICATIONS**. No Firestore, confirme um documento `platform: "android"` em `users/{seuUid}/fcmTokens`.

---

## 3. Como testar push com o app fechado

### Push de equipe (PWA e APK)
1. Confirme que os dois aparelhos vinculados (Secretário e Servo de Contas) têm token em `users/{uid}/fcmTokens`.
2. **Feche totalmente** o app/PWA no aparelho que vai receber (remova dos recentes no celular ou feche todas as abas no navegador).
3. No outro aparelho, crie ou confirme um lançamento no Modo Equipe.
4. A notificação deve chegar na bandeja do sistema mesmo com o app fechado; ao tocar, abre o app em `/`.

### Lembrete de recibo pendente (Cron)
1. Após um dia de reunião sem lançamento (depois das 11:00 BRT e posterior a `acceptedTermsAt`), chame:
   ```bash
   curl -H "Authorization: Bearer <CRON_SECRET>" \
     https://controle-de-donativos.vercel.app/api/cron/receipt-reminders
   ```
2. Confirme que a notificação chegou e que `users/{uid}/sentReminders/{data}` foi gravado.
3. Chamar novamente não deve reenviar o mesmo lembrete.

---

## Notas de segurança
- Ao sair da conta no app, o token FCM daquele aparelho é removido de `users/{uid}/fcmTokens`.
- Tokens expirados ou inválidos também são removidos automaticamente pelo servidor no próximo envio.
- As regras do Firestore (`firestore.rules`) continuam fechadas, mantendo `fcmTokens` restrito ao próprio dono.
- O login Google nativo usa `@capacitor-firebase/authentication` com `skipNativeAuth: true` + `signInWithCredential`, mantendo Web/PWA inalterado.
- O downloader nativo (`MainActivity.java`) e o banner de atualização aceitam apenas links `https://` de hosts confiáveis do GitHub.
