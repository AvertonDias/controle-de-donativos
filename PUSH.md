# Push com App Fechado — Controle de Donativos

Guia rápido para ativar e validar notificações em segundo plano no **PWA** e no **APK Android (Capacitor 8)**.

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
- Horários configurados após as 11:00 BRT são enviados na execução seguinte (no plano Vercel Pro, caso deseje disparo na hora exata, pode alterar o agendamento para `0 * * * *`).

---

## 2. APK Android (Capacitor 8)

### Firebase Console + arquivo local
1. Em **Firebase Console → Configurações do projeto → Seus apps → Adicionar app Android**, cadastre o pacote:
   ```
   com.controledonativos.app
   ```
2. Baixe o arquivo **`google-services.json`**.
3. Salve exatamente em:
   ```
   android/app/google-services.json
   ```
   *(Não commite credenciais se preferir manter fora do repositório; o `android/app/build.gradle` detecta o arquivo automaticamente.)*

### Build e sincronização
1. Gere o build estático e sincronize com o projeto Android (inclui `@capacitor/push-notifications`):
   ```bash
   npm run cap:build
   ```
2. Abra no Android Studio (`npm run cap:open`) e gere/instale o APK.
3. Ao abrir no Android 13+, toque em **Ativar** no banner (ou em **Configurações**) e aceite a permissão **POST_NOTIFICATIONS**.
4. No Firestore, confira se foi criado um documento com `platform: "android"` em `users/{seuUid}/fcmTokens`.

---

## 3. Como testar com o app fechado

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

## Notas
- Ao sair da conta no app, o token FCM daquele aparelho é removido de `users/{uid}/fcmTokens`.
- Tokens expirados ou inválidos também são removidos automaticamente pelo servidor no próximo envio.
- As regras do Firestore (`firestore.rules`) já mantêm `fcmTokens` restrito ao próprio dono.
