# Controle de Donativos e Auditoria 🪙

**Sistema de Conferência e Auditoria Financeira para Congregações**

O **Controle de Donativos** é um aplicativo PWA (Progressive Web App) altamente responsivo, desenvolvido especificamente para auxiliar o secretário da congregação na conferência de recibos e donativos recolhidos pelo servo das contas, garantindo precisão e agilidade nas auditorias trimestrais.

---

## 🚀 Principais Funcionalidades

### 📈 Conferência e Auditoria Financeira
- **Registro de Donativos**: Lançamento simplificado de donativos recolhidos, permitindo a conferência ágil de recibos pelo secretário.
- **Auditorias Trimestrais**: Ferramenta estruturada para conciliação de contas, essencial para as auditorias trimestrais obrigatórias.
- **Gestão de Livro-Caixa**: Controle detalhado de receitas e despesas com filtros por mês, facilitando o fechamento contábil.
- **Gráficos de Acompanhamento**: Painel visual dinâmico para acompanhamento da saúde financeira da congregação.

### 📄 Relatórios em PDF Profissionais
- Geração automatizada de relatórios contábeis mensais e anuais detalhados via `jsPDF` e `jsPDF-AutoTable`.
- Opções para **Abrir diretamente**, **Baixar no dispositivo** ou **Compartilhar nativamente** (ótimo para envio rápido via WhatsApp ou e-mail no celular).

### 🔒 Segurança e Conformidade (LGPD)
- **Aceitação Transparente de Termos**: Fluxo inteligente de aceitação de Termos de Uso e Política de Privacidade atualizada para novos cadastros e usuários já cadastrados (através de um Modal bloqueante de consentimento).
- **Tratamento de Dados Exclusivo**: Proteção e tratamento de informações cadastrais básicas conforme os limites do Marco Civil da Internet e da LGPD (Lei Geral de Proteção de Dados).

### 🛡️ Autenticação Inteligente e Zona de Perigo
- **Google Sign-In Inteligente**: Sistema de segurança que impede o login de contas do Google que não tenham sido cadastradas previamente (evitando criação indesejada de novos usuários ao errar o botão).
- **Exclusão Profunda e Definitiva**: Exclusão completa e segura da conta direto do aplicativo, que remove permanentemente tanto as credenciais de login quanto **todos os dados e doações** associados no Firestore, exigindo reautenticação por senha ou login social por questões de segurança.

---

## 🛠️ Tecnologias Utilizadas

Este projeto foi construído utilizando um ecossistema moderno e de alto desempenho:

*   **Framework**: [Next.js 15+](https://nextjs.org/) (com React 19 e App Router)
*   **Estilização**: [Tailwind CSS](https://tailwindcss.com/) com componentes acessíveis baseados em [Radix UI](https://www.radix-ui.com/)
*   **Banco de Dados & Autenticação**: [Firebase](https://firebase.google.com/) (Cloud Firestore e Firebase Authentication)
*   **Animações**: [Motion / Framer Motion](https://motion.dev/) para transições suaves e responsividade tátil refinada
*   **Gráficos**: [Recharts](https://recharts.org/) para visualizações financeiras de desempenho e projeções
*   **PDFs**: [jsPDF](https://github.com/parallax/jsPDF) para estruturar relatórios dinâmicos offline

---

## ⚙️ Como Executar o Projeto

Certifique-se de ter o **Node.js** e o gerenciador de pacotes (npm, bun ou yarn) instalados.

### 1. Instalar as dependências
```bash
npm install
```

### 2. Configurar Variáveis de Ambiente
Crie um arquivo `.env.local` na raiz do projeto com as credenciais do seu projeto Firebase:
```env
NEXT_PUBLIC_FIREBASE_API_KEY=seu_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=seu_auth_domain
NEXT_PUBLIC_FIREBASE_PROJECT_ID=seu_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=seu_storage_bucket
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=seu_messaging_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=seu_app_id
```

### 3. Executar o servidor de desenvolvimento
```bash
npm run dev
```
O aplicativo estará disponível em: [http://localhost:3000](http://localhost:3000)

### 4. Compilar para Produção (Build)
```bash
npm run build
npm start
```

---

## 👥 Contato e Autoria

Este aplicativo foi desenvolvido com foco na facilitação do trabalho voluntário e na integridade gerencial.

*   **Desenvolvedor**: Averton Silva Dias
*   **E-mail**: [tonaplicativos@gmail.com](mailto:tonaplicativos@gmail.com)
*   **Website**: [https://aplicativos-ton.vercel.app/](https://aplicativos-ton.vercel.app/)
